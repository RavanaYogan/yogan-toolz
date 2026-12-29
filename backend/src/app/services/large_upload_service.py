"""Large videos: the browser sends parts straight to R2, then this server fetches the file.

Ordinary uploads stay on POST /files/upload. A large one runs through a session:
create, sign part URLs, complete, then poll while the object is copied into the
workspace, where it becomes a normal upload. The session shares its id with that
upload, so repeating a step resumes it and never leaves a second copy.
"""

import logging
import shutil
import threading
import time
import uuid
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError, HTTPClientError

from app.config import settings
from app.logging_config import file_label
from app.services.auth_service import current_owner
from app.services.file_service import StoredFile, file_service, keyed_file_id
from app.services.validation_service import ValidationError
from app.services.workspace_service import UPLOADS

logger = logging.getLogger(__name__)

SESSIONS = "large_uploads"
MEGABYTE = 1024 * 1024
PART_BYTES = 16 * MEGABYTE
PART_URL_SECONDS = 15 * 60
#: An interrupted upload can be resumed this long after its last request.
RESUME_SECONDS = 60 * 60
#: Unfinished large uploads one account may hold at once.
MAX_OPEN_SESSIONS = 3
#: Copies from R2 running at once. More would only share the same connection.
FETCH_WORKERS = 2
READ_ATTEMPTS = 5
#: Room needed on disk per byte uploaded: the video, and a result about its size.
DISK_FACTOR = 3

NOT_FOUND = "This upload was not found or has expired. Choose the video again."
STORAGE_DOWN = "The upload storage did not answer. Try again."


class StorageUnavailable(Exception):
    """R2 failed in a way that may pass."""


class _Cancelled(Exception):
    """The session was removed while its object was being fetched."""


@dataclass(frozen=True)
class LargeUpload:
    upload_id: str
    #: "uploading", "fetching", "ready" or "failed".
    state: str
    part_bytes: int = PART_BYTES
    part_count: int = 0
    uploaded_parts: list[int] = field(default_factory=list)
    #: How much of the object this server has fetched.
    percent: int = 0
    error: str | None = None
    retryable: bool = False
    file: StoredFile | None = None


def enabled() -> bool:
    return bool(
        settings.r2_endpoint_url
        and settings.r2_bucket
        and settings.r2_access_key_id
        and settings.r2_secret_access_key
    )


def limit_for(tool: str) -> int:
    """Largest video a tool takes. Never below the ordinary upload limit."""
    if not enabled():
        return settings.max_upload_bytes
    large = settings.large_video_tool_limits.get(tool, settings.large_video_max_bytes)
    return max(large, settings.max_upload_bytes)


def require_within_limit(stored: StoredFile, tool: str) -> None:
    """Refuse a video uploaded for one tool in another that takes less."""
    limit = limit_for(tool)
    if stored.path.stat().st_size > limit:
        raise ValidationError(f"This tool takes videos up to {limit // MEGABYTE} MB.")


def _part_sizes(size: int) -> list[int]:
    full_parts, rest = divmod(size, PART_BYTES)
    return [PART_BYTES] * full_parts + ([rest] if rest else [])


def _error_code(error: ClientError) -> str:
    return str(error.response.get("Error", {}).get("Code", ""))


class _ObjectReader:
    """Reads an object front to back, reopening it where it stopped when the line drops."""

    def __init__(self, client, bucket: str, key: str, size: int, on_read: Callable[[int], None]):
        self._client = client
        self._source = {"Bucket": bucket, "Key": key}
        self._size = size
        self._on_read = on_read
        self._position = 0
        self._body = None

    def read(self, amount: int) -> bytes:
        for attempt in range(READ_ATTEMPTS):
            if self._position >= self._size:
                return b""
            try:
                if self._body is None:
                    self._body = self._client.get_object(
                        **self._source, Range=f"bytes={self._position}-"
                    )["Body"]
                chunk = self._body.read(min(amount, self._size - self._position))
                if not chunk:
                    raise ConnectionError("The object ended early")
            except (BotoCoreError, ClientError, HTTPClientError, OSError) as error:
                logger.warning(
                    "Fetch from storage interrupted",
                    extra={"event": "large_upload.read_retry", "reason": type(error).__name__},
                )
                self.close()
                time.sleep(attempt)
                continue
            self._position += len(chunk)
            self._on_read(self._position)
            return chunk
        raise StorageUnavailable("The object could not be read")

    def close(self) -> None:
        if self._body is not None:
            self._body.close()
            self._body = None


class LargeUploadService:
    def __init__(self):
        self._client = None
        self._client_lock = threading.Lock()
        self._session_locks = [threading.Lock() for _ in range(64)]
        self._executor = ThreadPoolExecutor(FETCH_WORKERS, thread_name_prefix="r2-fetch")
        self._jobs: dict[str, Future] = {}
        self._percent: dict[str, int] = {}

    @property
    def _workspace(self):
        return file_service.workspace

    @property
    def client(self):
        with self._client_lock:
            if self._client is None:
                self._client = boto3.client(
                    "s3",
                    endpoint_url=settings.r2_endpoint_url,
                    aws_access_key_id=settings.r2_access_key_id,
                    aws_secret_access_key=settings.r2_secret_access_key.get_secret_value(),
                    region_name="auto",
                    config=Config(
                        signature_version="s3v4",
                        connect_timeout=10,
                        read_timeout=30,
                        # R2 does not take the checksums newer SDKs add by default.
                        request_checksum_calculation="when_required",
                        response_checksum_validation="when_required",
                    ),
                )
            return self._client

    def _lock(self, upload_id: str) -> threading.Lock:
        return self._session_locks[int(upload_id, 16) % len(self._session_locks)]

    def _call(self, operation: str, **arguments):
        """One R2 request. ClientError passes through for callers that expect it."""
        try:
            return getattr(self.client, operation)(Bucket=settings.r2_bucket, **arguments)
        except (BotoCoreError, HTTPClientError) as error:
            raise StorageUnavailable(operation) from error

    def _open(self, upload_id: str) -> tuple[Path, dict] | None:
        """The caller's session, or None. Someone else's reads like a missing one."""
        entry_dir = self._workspace.entry_path(SESSIONS, upload_id)
        meta = self._workspace.read_meta(entry_dir) if entry_dir else None
        if entry_dir is None or meta is None or meta["owner"] != current_owner.get():
            return None
        return entry_dir, meta

    def _find(self, upload_id: str) -> tuple[tuple[Path, dict] | None, LargeUpload | None]:
        """The running session and the finished upload.

        Read in this order: a fetch stores the file before it drops the session,
        so an upload finishing right now is never missing from both.
        """
        session = self._open(upload_id)
        return session, self._ready(upload_id)

    def _ready(self, upload_id: str) -> LargeUpload | None:
        try:
            return LargeUpload(upload_id, "ready", file=file_service.get_upload(upload_id))
        except ValidationError:
            return None

    def _uploaded_sizes(self, meta: dict) -> dict[int, tuple[int, str]]:
        """Part number to (size, ETag), as R2 holds them."""
        parts: dict[int, tuple[int, str]] = {}
        marker = 0
        while True:
            page = self._call(
                "list_parts",
                Key=meta["key"],
                UploadId=meta["r2_upload_id"],
                PartNumberMarker=marker,
            )
            for part in page.get("Parts", []):
                parts[part["PartNumber"]] = (part["Size"], part["ETag"])
            if not page.get("IsTruncated"):
                return parts
            marker = page["NextPartNumberMarker"]

    def _complete_parts(self, meta: dict) -> dict[int, tuple[int, str]]:
        """The parts that arrived whole."""
        expected = _part_sizes(meta["size"])
        return {
            number: part
            for number, part in self._uploaded_sizes(meta).items()
            if number <= len(expected) and part[0] == expected[number - 1]
        }

    def _describe(self, upload_id: str, meta: dict) -> LargeUpload:
        part_count = len(_part_sizes(meta["size"]))
        if meta["state"] == "failed":
            return LargeUpload(
                upload_id,
                "failed",
                part_count=part_count,
                error=meta["error"],
                retryable=meta["retryable"],
            )
        if meta["state"] == "fetching":
            return LargeUpload(
                upload_id,
                "fetching",
                part_count=part_count,
                percent=self._percent.get(upload_id, 0),
            )
        return LargeUpload(
            upload_id,
            "uploading",
            part_count=part_count,
            uploaded_parts=sorted(self._complete_parts(meta)),
        )

    def _make_room(self, owner: str | None) -> None:
        """Keep the caller within MAX_OPEN_SESSIONS by dropping their longest idle upload."""
        bucket = self._workspace.root / SESSIONS
        entries = bucket.iterdir() if bucket.is_dir() else ()
        sessions = [(entry, self._workspace.read_meta(entry)) for entry in entries]
        own = [(entry, meta) for entry, meta in sessions if meta and meta["owner"] == owner]
        if len(own) < MAX_OPEN_SESSIONS:
            return
        idle = [session for session in own if session[1]["state"] != "fetching"]
        if not idle:
            raise ValidationError(
                f"{MAX_OPEN_SESSIONS} of your videos are still being prepared. "
                "Wait for one to finish."
            )
        self._discard(*min(idle, key=lambda session: session[0].stat().st_mtime))

    def create(self, filename: str, size: int, tool: str, upload_key: str) -> LargeUpload:
        """Start a large upload, or pick up the one with this key where it stopped."""
        limit = limit_for(tool)
        if not enabled() or size > limit:
            raise ValidationError(f"File exceeds the {limit // MEGABYTE} MB limit.")

        upload_id = keyed_file_id(upload_key, "video")
        with self._lock(upload_id):
            session, ready = self._find(upload_id)
            if ready is not None:
                return ready
            if session is not None:
                resumed = self._resume(upload_id, *session, size)
                if resumed is not None:
                    return resumed

            self._make_room(current_owner.get())
            self._workspace.root.mkdir(parents=True, exist_ok=True)
            if shutil.disk_usage(self._workspace.root).free < size * DISK_FACTOR:
                logger.error("No room for a large upload", extra={"event": "large_upload.disk_full"})
                raise ValidationError("The server has no room for a video this large right now.")

            key = f"uploads/{upload_id}/{uuid.uuid4().hex}"
            started = self._call(
                "create_multipart_upload", Key=key, ContentType="application/octet-stream"
            )
            _, entry_dir = self._workspace.create_entry(SESSIONS, upload_id)
            meta = {
                "owner": current_owner.get(),
                "filename": filename,
                "size": size,
                "tool": tool,
                "upload_key": upload_key,
                "key": key,
                "r2_upload_id": started["UploadId"],
                "state": "uploading",
            }
            self._workspace.write_meta(entry_dir, meta)
            logger.info(
                "Large upload started",
                extra={
                    "event": "large_upload.started",
                    "file_id": upload_id,
                    "file": file_label(filename),
                    "bytes": size,
                },
            )
            return LargeUpload(upload_id, "uploading", part_count=len(_part_sizes(size)))

    def _resume(
        self, upload_id: str, entry_dir: Path, meta: dict, size: int
    ) -> LargeUpload | None:
        """The session's current state, or None once an unusable one is cleared away."""
        if meta["size"] == size:
            if meta["state"] == "failed" and meta["retryable"]:
                self._start_fetch(upload_id, entry_dir, meta)
            if meta["state"] == "fetching":
                self._ensure_fetch(upload_id)
            if meta["state"] != "failed":
                try:
                    return self._describe(upload_id, meta)
                except ClientError as error:
                    if _error_code(error) != "NoSuchUpload":
                        raise
        self._discard(entry_dir, meta)
        return None

    def part_urls(self, upload_id: str, part_numbers: list[int]) -> dict[int, str]:
        """Short-lived PUT links, each good for one part of exactly its expected size."""
        session = self._open(upload_id)
        if session is None:
            raise ValidationError(NOT_FOUND)
        _, meta = session
        sizes = _part_sizes(meta["size"])
        if meta["state"] != "uploading" or any(number > len(sizes) for number in part_numbers):
            raise ValidationError("Those parts are not part of this upload.")
        return {
            number: self.client.generate_presigned_url(
                "upload_part",
                Params={
                    "Bucket": settings.r2_bucket,
                    "Key": meta["key"],
                    "UploadId": meta["r2_upload_id"],
                    "PartNumber": number,
                    "ContentLength": sizes[number - 1],
                },
                ExpiresIn=PART_URL_SECONDS,
            )
            for number in part_numbers
        }

    def complete(self, upload_id: str) -> LargeUpload:
        """Join the parts and start fetching. Still "uploading" when parts are missing."""
        with self._lock(upload_id):
            session, ready = self._find(upload_id)
            if ready is not None:
                return ready
            if session is None:
                raise ValidationError(NOT_FOUND)
            entry_dir, meta = session
            if meta["state"] != "uploading":
                return self._describe(upload_id, meta)

            try:
                parts = self._complete_parts(meta)
                if len(parts) < len(_part_sizes(meta["size"])):
                    return self._describe(upload_id, meta)
                self._call(
                    "complete_multipart_upload",
                    Key=meta["key"],
                    UploadId=meta["r2_upload_id"],
                    MultipartUpload={
                        "Parts": [
                            {"PartNumber": number, "ETag": etag}
                            for number, (_, etag) in sorted(parts.items())
                        ]
                    },
                )
            except ClientError as error:
                # Joined already, by a request whose reply was lost.
                if _error_code(error) != "NoSuchUpload" or not self._object_is_whole(meta):
                    raise
            self._start_fetch(upload_id, entry_dir, meta)
            return self._describe(upload_id, meta)

    def _object_is_whole(self, meta: dict) -> bool:
        try:
            return self._call("head_object", Key=meta["key"])["ContentLength"] == meta["size"]
        except ClientError:
            return False

    def status(self, upload_id: str) -> LargeUpload:
        session, ready = self._find(upload_id)
        if ready is not None:
            return ready
        if session is None:
            raise ValidationError(NOT_FOUND)
        _, meta = session
        if meta["state"] == "fetching":
            self._ensure_fetch(upload_id)
        return self._describe(upload_id, meta)

    def abort(self, upload_id: str) -> None:
        """Forget an upload and delete what R2 holds of it."""
        with self._lock(upload_id):
            session = self._open(upload_id)
            if session is not None:
                self._discard(*session)

    def _discard(self, entry_dir: Path, meta: dict) -> None:
        """Remove a session. A running fetch notices, and deletes the object itself."""
        self._delete_remote(meta)
        self._workspace.delete_entry(entry_dir)

    def _delete_remote(self, meta: dict) -> None:
        try:
            self._call("abort_multipart_upload", Key=meta["key"], UploadId=meta["r2_upload_id"])
        except ClientError as error:
            if _error_code(error) != "NoSuchUpload":
                raise
        self._call("delete_object", Key=meta["key"])

    def _start_fetch(self, upload_id: str, entry_dir: Path, meta: dict) -> None:
        meta["state"] = "fetching"
        self._workspace.write_meta(entry_dir, meta)
        self._ensure_fetch(upload_id)

    def _ensure_fetch(self, upload_id: str) -> None:
        """Run the fetch unless it is running, as after a server restart."""
        with self._client_lock:
            job = self._jobs.get(upload_id)
            if job is None or job.done():
                self._percent[upload_id] = 0
                self._jobs[upload_id] = self._executor.submit(
                    self._fetch, upload_id, current_owner.get()
                )

    def _fetch(self, upload_id: str, owner: str | None) -> None:
        """Copy the object into the workspace as an ordinary upload, then delete it."""
        current_owner.set(owner)
        # Asked for by a check that may have read the state just before it changed.
        session, ready = self._find(upload_id)
        if session is None or ready is not None or session[1]["state"] != "fetching":
            return
        entry_dir, meta = session

        def on_read(position: int) -> None:
            if not entry_dir.is_dir():
                raise _Cancelled(upload_id)
            # Looking them up marks both as in use, however slow the copy is.
            self._workspace.entry_path(SESSIONS, upload_id)
            self._workspace.entry_path(UPLOADS, upload_id)
            self._percent[upload_id] = min(position * 100 // meta["size"], 99)

        reader = _ObjectReader(self.client, settings.r2_bucket, meta["key"], meta["size"], on_read)
        try:
            file_service.save_upload(
                reader,
                meta["filename"],
                kind="video",
                upload_key=meta["upload_key"],
                limit=meta["size"],
            )
            self._discard(entry_dir, meta)
        except _Cancelled:
            self._delete_quietly(meta)
        except ValidationError as error:
            self._fail(entry_dir, meta, str(error), retryable=False)
            self._delete_quietly(meta)
        except Exception:
            logger.exception("Large upload could not be fetched")
            if self._ready(upload_id) is None:
                self._fail(entry_dir, meta, STORAGE_DOWN, retryable=True)
        finally:
            reader.close()
            self._percent.pop(upload_id, None)

    def _fail(self, entry_dir: Path, meta: dict, error: str, *, retryable: bool) -> None:
        # Locked, or a cancel that is deleting the session could leave this file behind.
        with self._lock(entry_dir.name):
            if entry_dir.is_dir():
                meta.update(state="failed", error=error, retryable=retryable)
                self._workspace.write_meta(entry_dir, meta)

    def _delete_quietly(self, meta: dict) -> None:
        try:
            self._delete_remote(meta)
        except (ClientError, StorageUnavailable):
            logger.warning("Object left in storage", extra={"event": "large_upload.delete_failed"})

    def purge_expired(self) -> int:
        """Drop sessions idle past RESUME_SECONDS, with their parts in R2."""
        bucket = self._workspace.root / SESSIONS
        if not enabled() or not bucket.is_dir():
            return 0
        cutoff = time.time() - RESUME_SECONDS
        removed = 0
        for entry_dir in bucket.iterdir():
            job = self._jobs.get(entry_dir.name)
            if entry_dir.stat().st_mtime >= cutoff or (job is not None and not job.done()):
                continue
            meta = self._workspace.read_meta(entry_dir)
            try:
                if meta is not None:
                    self._delete_remote(meta)
            except (ClientError, StorageUnavailable):
                logger.warning("Purge will retry", extra={"event": "large_upload.purge_failed"})
                continue
            self._workspace.delete_entry(entry_dir)
            removed += 1
        self._jobs = {key: job for key, job in self._jobs.items() if not job.done()}
        return removed


large_upload_service = LargeUploadService()
