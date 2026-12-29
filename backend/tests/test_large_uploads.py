"""Large videos sent in parts to R2, against an in-memory stand-in for the bucket."""

import io
import os
import threading
import time
import uuid

import pytest
from botocore.exceptions import ClientError
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.config import settings
from app.main import app
from app.services import large_upload_service as module
from app.services.auth_service import current_owner
from app.services.file_service import file_service

PART_BYTES = 4096
API = "/api/v1/large-uploads"


class FakeBucket:
    """The S3 calls the service makes, kept in dicts."""

    def __init__(self):
        self.uploads: dict[str, dict[int, bytes]] = {}
        self.objects: dict[str, bytes] = {}
        #: Reads that break off after this many bytes, one entry per read.
        self.broken_reads: list[int] = []
        #: While cleared, reads wait.
        self.readable = threading.Event()
        self.readable.set()

    def _parts(self, upload_id: str) -> dict[int, bytes]:
        if upload_id not in self.uploads:
            raise ClientError({"Error": {"Code": "NoSuchUpload"}}, "UploadPart")
        return self.uploads[upload_id]

    def create_multipart_upload(self, Bucket, Key, ContentType):
        upload_id = uuid.uuid4().hex
        self.uploads[upload_id] = {}
        return {"UploadId": upload_id}

    def generate_presigned_url(self, operation, Params, ExpiresIn):
        return f"{Params['UploadId']}/{Params['PartNumber']}/{Params['ContentLength']}"

    def put(self, url: str, content: bytes) -> None:
        upload_id, part_number, size = url.split("/")
        assert len(content) == int(size)
        self._parts(upload_id)[int(part_number)] = content

    def list_parts(self, Bucket, Key, UploadId, PartNumberMarker):
        """Two parts a page, so paging is exercised."""
        later = sorted(n for n in self._parts(UploadId) if n > PartNumberMarker)
        page = later[:2]
        return {
            "Parts": [
                {"PartNumber": n, "Size": len(self.uploads[UploadId][n]), "ETag": str(n)}
                for n in page
            ],
            "IsTruncated": len(later) > 2,
            "NextPartNumberMarker": page[-1] if page else 0,
        }

    def complete_multipart_upload(self, Bucket, Key, UploadId, MultipartUpload):
        parts = self._parts(UploadId)
        self.objects[Key] = b"".join(parts[part["PartNumber"]] for part in MultipartUpload["Parts"])
        del self.uploads[UploadId]

    def abort_multipart_upload(self, Bucket, Key, UploadId):
        self._parts(UploadId)
        del self.uploads[UploadId]

    def head_object(self, Bucket, Key):
        return {"ContentLength": len(self.objects[Key])}

    def delete_object(self, Bucket, Key):
        self.objects.pop(Key, None)

    def get_object(self, Bucket, Key, Range):
        content = self.objects[Key][int(Range.removeprefix("bytes=").removesuffix("-")) :]
        broken_after = self.broken_reads.pop(0) if self.broken_reads else None
        return {"Body": _Body(content[:broken_after], self.readable)}

    @property
    def is_empty(self) -> bool:
        return not self.uploads and not self.objects


class _Body(io.BytesIO):
    def __init__(self, content: bytes, readable: threading.Event):
        super().__init__(content)
        self._readable = readable

    def read(self, amount: int = -1) -> bytes:
        self._readable.wait(5)
        return super().read(min(amount, 1024))


@pytest.fixture
def bucket(workspace, monkeypatch):
    fake = FakeBucket()
    for name in ("r2_endpoint_url", "r2_bucket", "r2_access_key_id"):
        monkeypatch.setattr(settings, name, "test")
    monkeypatch.setattr(settings, "r2_secret_access_key", SecretStr("test"))
    monkeypatch.setattr(module, "PART_BYTES", PART_BYTES)
    monkeypatch.setattr(module.time, "sleep", lambda seconds: None)
    monkeypatch.setattr(module.large_upload_service, "_client", fake)
    yield fake
    fake.readable.set()


@pytest.fixture
def client(workspace):
    return TestClient(app)


@pytest.fixture
def video(make_video) -> bytes:
    return make_video("clip.mp4").read_bytes()


def _create(client, size: int, key: str | None = None, tool: str = "compress-video", **kwargs):
    payload = {
        "filename": "clip.mp4",
        "size": size,
        "tool": tool,
        "upload_key": key or uuid.uuid4().hex,
    }
    return client.post(API, json=payload, **kwargs)


def _send_parts(client, bucket: FakeBucket, upload: dict, content: bytes, parts=None) -> None:
    numbers = parts or range(1, upload["part_count"] + 1)
    reply = client.post(f"{API}/{upload['upload_id']}/parts", json={"part_numbers": list(numbers)})
    for number, url in reply.json()["urls"].items():
        start = (int(number) - 1) * PART_BYTES
        bucket.put(url, content[start : start + PART_BYTES])


def _finish(client, upload_id: str) -> dict:
    """Poll until the server has the file or has given up."""
    deadline = time.monotonic() + 10
    while time.monotonic() < deadline:
        state = client.get(f"{API}/{upload_id}").json()
        if state["state"] in ("ready", "failed"):
            module.large_upload_service._jobs[upload_id].result(5)
            return state
    raise AssertionError("The upload never finished")


def _upload(client, bucket: FakeBucket, content: bytes, key: str | None = None) -> dict:
    upload = _create(client, len(content), key).json()
    _send_parts(client, bucket, upload, content)
    client.post(f"{API}/{upload['upload_id']}/complete")
    return _finish(client, upload["upload_id"])


def test_parts_become_an_ordinary_upload(client, bucket, video, workspace):
    state = _upload(client, bucket, video)
    assert state["state"] == "ready"
    stored = file_service.get_upload(state["file"]["file_id"])
    assert stored.path.read_bytes() == video
    assert stored.kind == "video"
    assert bucket.is_empty
    assert not list((workspace.root / module.SESSIONS).iterdir())

    reply = client.post(
        "/api/v1/tools/rotate-video", json={"file_id": stored.file_id, "rotation": "90"}
    )
    assert reply.status_code == 200, reply.text


def test_repeating_the_key_resumes_with_the_parts_that_arrived(client, bucket, video):
    key = uuid.uuid4().hex
    upload = _create(client, len(video), key).json()
    _send_parts(client, bucket, upload, video, parts=[1, 2, 4])

    resumed = _create(client, len(video), key).json()
    assert resumed["upload_id"] == upload["upload_id"]
    assert resumed["uploaded_parts"] == [1, 2, 4]


def test_completing_with_a_part_missing_asks_for_it(client, bucket, video):
    upload = _create(client, len(video)).json()
    everything = set(range(1, upload["part_count"] + 1))
    _send_parts(client, bucket, upload, video, parts=sorted(everything - {2}))

    state = client.post(f"{API}/{upload['upload_id']}/complete").json()
    assert state["state"] == "uploading"
    assert set(state["uploaded_parts"]) == everything - {2}


def test_a_lost_complete_reply_is_harmless(client, bucket, video, workspace):
    """R2 joined the parts but the server never recorded it."""
    upload = _create(client, len(video)).json()
    _send_parts(client, bucket, upload, video)
    meta = workspace.read_meta(workspace.root / module.SESSIONS / upload["upload_id"])
    parts = [{"PartNumber": number} for number in range(1, upload["part_count"] + 1)]
    bucket.complete_multipart_upload("test", meta["key"], meta["r2_upload_id"], {"Parts": parts})

    client.post(f"{API}/{upload['upload_id']}/complete")
    assert _finish(client, upload["upload_id"])["state"] == "ready"


def test_same_key_after_finishing_returns_the_stored_file(client, bucket, video, workspace):
    key = uuid.uuid4().hex
    first = _upload(client, bucket, video, key)
    again = _create(client, len(video), key).json()
    assert again["state"] == "ready"
    assert again["file"] == first["file"]
    assert len(list((workspace.root / "uploads").iterdir())) == 1


def test_a_broken_fetch_continues_where_it_stopped(client, bucket, video):
    bucket.broken_reads = [1500, 700]
    state = _upload(client, bucket, video)
    assert state["state"] == "ready"
    assert file_service.get_upload(state["file"]["file_id"]).path.read_bytes() == video


def test_an_upload_finishing_during_a_check_is_not_lost(client, bucket, video, monkeypatch):
    """The session ends between the two lookups of one status request."""
    service = module.large_upload_service
    upload = _create(client, len(video)).json()
    upload_id = upload["upload_id"]
    _send_parts(client, bucket, upload, video)
    bucket.readable.clear()
    client.post(f"{API}/{upload_id}/complete")

    first_lookup = service._open

    def finish_after_lookup(looked_up: str):
        session = first_lookup(looked_up)
        monkeypatch.setattr(service, "_open", first_lookup)
        bucket.readable.set()
        service._jobs[upload_id].result(5)
        return session

    monkeypatch.setattr(service, "_open", finish_after_lookup)
    assert client.get(f"{API}/{upload_id}").json()["state"] == "ready"


def test_storage_outage_can_be_retried_without_sending_again(client, bucket, video):
    key = uuid.uuid4().hex
    bucket.broken_reads = [0] * module.READ_ATTEMPTS
    failed = _upload(client, bucket, video, key)
    assert (failed["state"], failed["retryable"]) == ("failed", True)

    retried = _create(client, len(video), key).json()
    assert retried["state"] in ("fetching", "ready")
    assert _finish(client, retried["upload_id"])["state"] == "ready"


def test_fetch_restarts_after_a_server_restart(client, bucket, video, workspace):
    upload = _create(client, len(video)).json()
    upload_id = upload["upload_id"]
    _send_parts(client, bucket, upload, video)
    client.post(f"{API}/{upload_id}/complete")
    _finish(client, upload_id)

    # Rebuild what a server killed half way leaves behind.
    upload = _create(client, len(video), uuid.uuid4().hex).json()
    upload_id = upload["upload_id"]
    _send_parts(client, bucket, upload, video)
    session = workspace.root / module.SESSIONS / upload_id
    meta = workspace.read_meta(session)
    parts = [{"PartNumber": number} for number in range(1, upload["part_count"] + 1)]
    bucket.complete_multipart_upload("test", meta["key"], meta["r2_upload_id"], {"Parts": parts})
    workspace.write_meta(session, {**meta, "state": "fetching"})
    _, partial = workspace.create_entry("uploads", upload_id)
    (partial / "clip.mp4").write_bytes(video[:1000])

    assert _finish(client, upload_id)["state"] == "ready"
    assert file_service.get_upload(upload_id).path.read_bytes() == video


def test_a_file_that_is_no_video_is_refused_and_removed(client, bucket):
    state = _upload(client, bucket, b"not a video" * 1000)
    assert (state["state"], state["retryable"]) == ("failed", False)
    assert "not a readable video" in state["error"]
    assert bucket.is_empty


def test_a_fetch_that_fails_during_a_cancel_leaves_nothing(client, bucket, video, workspace, monkeypatch):
    upload = _create(client, len(video)).json()
    upload_id = upload["upload_id"]
    _send_parts(client, bucket, upload, video)
    object_gone, writing = threading.Event(), threading.Event()
    delete_object, delete_entry, write_meta = bucket.delete_object, workspace.delete_entry, workspace.write_meta

    def fail_once_gone(**_request):
        object_gone.wait(5)
        raise KeyError("gone")

    def delete_object_first(**request):
        delete_object(**request)
        object_gone.set()

    def delete_entry_late(entry_dir):
        if entry_dir.parent.name == module.SESSIONS:
            writing.wait(0.5)
        delete_entry(entry_dir)

    def write_slowly(entry_dir, meta):
        if meta.get("state") == "failed":
            writing.set()
            time.sleep(0.2)
        write_meta(entry_dir, meta)

    monkeypatch.setattr(bucket, "get_object", fail_once_gone)
    monkeypatch.setattr(bucket, "delete_object", delete_object_first)
    monkeypatch.setattr(workspace, "delete_entry", delete_entry_late)
    monkeypatch.setattr(workspace, "write_meta", write_slowly)
    client.post(f"{API}/{upload_id}/complete")

    assert client.post(f"{API}/{upload_id}/abort").status_code == 204
    module.large_upload_service._jobs[upload_id].result(5)
    assert not list((workspace.root / module.SESSIONS).iterdir())


@pytest.mark.parametrize("while_fetching", [False, True])
def test_cancelling_removes_everything(client, bucket, video, workspace, while_fetching):
    upload = _create(client, len(video)).json()
    upload_id = upload["upload_id"]
    _send_parts(client, bucket, upload, video)
    if while_fetching:
        bucket.readable.clear()
        client.post(f"{API}/{upload_id}/complete")
    assert client.post(f"{API}/{upload_id}/abort").status_code == 204
    if while_fetching:
        bucket.readable.set()
        module.large_upload_service._jobs[upload_id].result(5)

    assert bucket.is_empty
    assert not list((workspace.root / module.SESSIONS).iterdir())
    assert not list((workspace.root / "uploads").iterdir())
    assert client.get(f"{API}/{upload_id}").status_code == 400


def test_size_limits_follow_the_tool(client, bucket, monkeypatch):
    monkeypatch.setattr(settings, "large_video_tool_limits", {"reverse-video": 1})
    megabyte = module.MEGABYTE
    assert _create(client, 500 * megabyte).status_code == 200
    assert "500 MB" in _create(client, 500 * megabyte + 1).json()["detail"]
    # A tool's own limit never goes below the ordinary one.
    assert "100 MB" in _create(client, 101 * megabyte, tool="reverse-video").json()["detail"]


def test_large_uploads_are_off_without_r2(client, workspace):
    reply = _create(client, 101 * module.MEGABYTE)
    assert reply.status_code == 400
    assert "100 MB" in reply.json()["detail"]


def test_a_video_over_a_tools_limit_is_refused_there(client, bucket, video, monkeypatch):
    upload = _upload(client, bucket, video)
    monkeypatch.setattr(settings, "max_upload_bytes", len(video) - 1)
    monkeypatch.setattr(settings, "large_video_tool_limits", {"reverse-video": 1})
    payload = {"file_id": upload["file"]["file_id"]}
    assert client.post("/api/v1/tools/reverse-video", json=payload).status_code == 400


def test_a_fourth_upload_replaces_the_longest_idle_one(client, bucket, workspace):
    uploads = [_create(client, PART_BYTES).json()["upload_id"] for _ in range(3)]
    for age, upload_id in zip((10, 300, 20), uploads):
        idle_since = time.time() - age
        os.utime(workspace.root / module.SESSIONS / upload_id, (idle_since, idle_since))

    assert _create(client, PART_BYTES).status_code == 200
    left = {entry.name for entry in (workspace.root / module.SESSIONS).iterdir()}
    assert uploads[1] not in left
    assert {uploads[0], uploads[2]} <= left
    assert len(bucket.uploads) == 3


def test_abandoned_uploads_are_purged_with_their_parts(client, bucket, video, workspace):
    upload = _create(client, len(video)).json()
    _send_parts(client, bucket, upload, video, parts=[1])
    assert module.large_upload_service.purge_expired() == 0

    os.utime(workspace.root / module.SESSIONS / upload["upload_id"], (1, 1))
    assert module.large_upload_service.purge_expired() == 1
    assert bucket.is_empty


def test_no_room_on_disk_is_said_before_anything_is_sent(client, bucket, monkeypatch):
    class Usage:
        free = 0

    monkeypatch.setattr(module.shutil, "disk_usage", lambda path: Usage)
    assert "no room" in _create(client, PART_BYTES).json()["detail"]
    assert bucket.is_empty


def test_another_account_cannot_touch_an_upload(bucket, workspace):
    service = module.large_upload_service
    token = current_owner.set("owner-a")
    try:
        key = uuid.uuid4().hex
        upload_id = service.create("clip.mp4", PART_BYTES, "compress-video", key).upload_id
        current_owner.set("owner-b")
        for attempt in (service.status, service.complete, lambda i: service.part_urls(i, [1])):
            with pytest.raises(module.ValidationError):
                attempt(upload_id)
        service.abort(upload_id)
        assert len(bucket.uploads) == 1
        other = service.create("clip.mp4", PART_BYTES, "compress-video", key)
        assert other.upload_id != upload_id
    finally:
        current_owner.reset(token)


def test_signed_out_requests_are_refused(client, bucket, monkeypatch):
    monkeypatch.setattr(settings, "auth_required", True)
    monkeypatch.setattr(settings, "supabase_url", "https://project.supabase.co")
    assert _create(client, PART_BYTES).status_code == 401
