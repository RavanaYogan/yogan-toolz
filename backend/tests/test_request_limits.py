"""Limits that keep one caller from filling the disk or taking the whole server."""

import asyncio
import gc
import logging
import os
import subprocess
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import imageio_ffmpeg
import jwt
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from PIL import Image
from pypdf import PdfReader, PdfWriter
from pypdf.generic import ArrayObject, DictionaryObject, NameObject, NumberObject, StreamObject

from app.config import settings
from app.logging_config import configure_logging
from app.main import app
from app.processors import redact_pdf
from app.processors.jpg_to_pdf import jpg_to_pdf_processor
from app.processors.pdf_to_image import pdf_to_image_processor
from app.processors.redact_pdf import redact_pdf_processor
from app.schemas.forms import RedactBox
from app.services import auth_service, request_guard, social_video_service, work_slots
from app.services.auth_service import EMAIL_UNCONFIRMED, RATE_WINDOW_SECONDS, RateLimiter
from app.services.validation_service import ValidationError, validation_service
from app.services.work_slots import SERVER_BUSY, USER_BUSY, WorkSlots

SUPABASE_URL = "https://example.supabase.co"
JWT_SECRET = "test-secret-that-is-at-least-32-bytes-long"
SITE = "https://site.test"
UPLOAD = "/api/v1/files/upload"
MERGE = "/api/v1/tools/merge"
CHUNK = b"x" * 64 * 1024
FORM = {"content-type": "multipart/form-data; boundary=edge"}
FORM_START = (
    b'--edge\r\nContent-Disposition: form-data; name="file"; filename="a.bin"\r\n'
    b"Content-Type: application/octet-stream\r\n\r\n"
)


def _sign_in(sub: str = "alice", **claims) -> dict[str, str]:
    token = jwt.encode(
        {
            "sub": sub,
            "aud": "authenticated",
            "iss": f"{SUPABASE_URL}/auth/v1",
            "exp": int(time.time()) + 3600,
        }
        | claims,
        JWT_SECRET,
        algorithm="HS256",
    )
    return {"authorization": f"Bearer {token}"}


@pytest.fixture
def hosted(monkeypatch):
    monkeypatch.setattr(settings, "auth_required", True)
    monkeypatch.setattr(settings, "supabase_url", SUPABASE_URL)
    monkeypatch.setattr(settings, "supabase_jwt_secret", JWT_SECRET)
    auth_service.rate_limiter.reset()
    yield
    auth_service.rate_limiter.reset()


@pytest.fixture
def client(workspace):
    with TestClient(app) as test_client:
        yield test_client


def _post_endless_body(
    path: str,
    headers: dict[str, str],
    query: str = "",
    leave_after: int | None = None,
    stall_after: int | None = None,
    pause: float = 0,
):
    """POST a body that never ends, or whose sender leaves or falls silent after some chunks.

    Returns the status, the reply and how many chunks were read.
    """
    chunks_read = 0
    sent = []

    async def receive():
        nonlocal chunks_read
        if chunks_read == leave_after or chunks_read == 4000:
            return {"type": "http.disconnect"}
        if chunks_read == stall_after:
            await asyncio.sleep(30)
        await asyncio.sleep(pause)
        chunks_read += 1
        body = FORM_START if chunks_read == 1 else CHUNK
        return {"type": "http.request", "body": body, "more_body": True}

    async def send(message):
        sent.append(message)

    scope = {
        "type": "http",
        "http_version": "1.1",
        "method": "POST",
        "scheme": "http",
        "path": path,
        "raw_path": path.encode(),
        "root_path": "",
        "query_string": query.encode(),
        "headers": [(name.encode(), value.encode()) for name, value in headers.items()],
        "client": ("127.0.0.1", 1),
        "server": ("testserver", 80),
    }
    asyncio.run(app(scope, receive, send))
    body = b"".join(message.get("body", b"") for message in sent)
    return sent[0]["status"], body.decode(), chunks_read


@pytest.mark.parametrize("path", [UPLOAD, MERGE, "/api/v1/shares", "/no/such/path"])
@pytest.mark.parametrize("login", [{}, {"authorization": "Bearer nonsense"}])
def test_without_a_sign_in_no_body_is_read(hosted, workspace, path, login):
    status, _, chunks_read = _post_endless_body(path, FORM | login)

    assert status == 401
    assert chunks_read == 0


def test_a_refused_upload_can_be_read_by_the_site(hosted, client, monkeypatch):
    origin = settings.cors_origins[0]

    reply = client.post(UPLOAD, files={"file": ("a.pdf", b"%PDF-")}, headers={"origin": origin})

    assert reply.status_code == 401
    assert reply.headers["access-control-allow-origin"] == origin


@pytest.mark.parametrize("declared", [{}, {"content-length": "12"}])
def test_an_upload_is_stopped_at_the_limit_whatever_size_it_claims(hosted, workspace, monkeypatch, declared):
    monkeypatch.setattr(settings, "max_upload_bytes", 1024 * 1024)

    status, reply, chunks_read = _post_endless_body(UPLOAD, FORM | _sign_in() | declared)

    assert status == 413
    assert "1 MB limit" in reply
    assert chunks_read <= 18


def test_a_declared_size_over_the_limit_is_refused_unread(hosted, workspace):
    too_big = {"content-length": str(settings.max_upload_bytes * 2)}

    status, _, chunks_read = _post_endless_body(UPLOAD, FORM | _sign_in() | too_big)

    assert (status, chunks_read) == (413, 0)


def test_a_json_body_has_its_own_limit(hosted, workspace):
    status, _, chunks_read = _post_endless_body(MERGE, {"content-type": "application/json"} | _sign_in())

    assert status == 413
    assert chunks_read <= request_guard.MAX_JSON_BYTES // len(CHUNK) + 2


def test_a_json_body_that_drips_is_given_up(hosted, workspace, monkeypatch):
    monkeypatch.setattr(request_guard, "STALLED_SECONDS", 0.3)
    headers = {"content-type": "application/json"} | _sign_in()

    status, _, chunks_read = _post_endless_body(MERGE, headers, pause=0.1)

    assert status == 408
    assert chunks_read < 6


def test_a_line_break_in_the_address_finds_no_route(hosted, workspace):
    status, _, chunks_read = _post_endless_body(UPLOAD + "\n", FORM | _sign_in())

    assert (status, chunks_read) == (404, 0)


@pytest.mark.parametrize(
    ("tool", "body"),
    [
        ("folder-to-zip", {"entries": [{}] * 300_000}),
        ("organize", {"file_id": "a", "order": [""] * 200_000}),
        ("fill-form", {"file_id": "a", "values": {str(number): [] for number in range(60_000)}}),
    ],
)
def test_a_long_list_of_mistakes_gets_a_short_answer(client, tool, body):
    reply = client.post(f"/api/v1/tools/{tool}", json=body)

    assert reply.status_code == 422
    assert len(reply.json()["detail"]) <= 2


def test_an_upload_that_stops_arriving_is_given_up(hosted, workspace, monkeypatch):
    monkeypatch.setattr(request_guard, "STALLED_SECONDS", 0.1)

    status, reply, chunks_read = _post_endless_body(UPLOAD, FORM | _sign_in(), stall_after=3)

    assert (status, chunks_read) == (408, 3)
    assert "connection was lost" in reply
    assert not request_guard.upload_slots._running


def _open_temp_files() -> int:
    """Temporary files this process holds open. They have no name, so they show up as deleted."""
    names = []
    for link in Path("/proc/self/fd").iterdir():
        try:
            names.append(os.readlink(link))
        except FileNotFoundError:
            pass  # The handle that listed the folder itself.
    return sum("(deleted)" in name for name in names)


@pytest.mark.skipif(not Path("/proc/self/fd").exists(), reason="Linux lists open files here")
@pytest.mark.parametrize("ending", [{}, {"leave_after": 40}, {"stall_after": 40}])
def test_an_unfinished_upload_leaves_no_file_behind(hosted, workspace, monkeypatch, ending):
    monkeypatch.setattr(settings, "max_upload_bytes", 4 * 1024 * 1024)
    monkeypatch.setattr(request_guard, "STALLED_SECONDS", 0.1)
    gc.collect()
    before = _open_temp_files()
    gc.disable()
    try:
        status, _, chunks_read = _post_endless_body(UPLOAD, FORM | _sign_in(), **ending)
        assert _open_temp_files() == before
    finally:
        gc.enable()

    assert status in (408, 413, 499)
    assert chunks_read >= 40


def test_uploads_wait_for_their_turn_unread(hosted, workspace, monkeypatch):
    monkeypatch.setattr(work_slots, "WAIT_SECONDS", 0)
    monkeypatch.setattr(request_guard, "upload_slots", WorkSlots(total=1, per_user=0))

    status, reply, chunks_read = _post_endless_body(UPLOAD, FORM | _sign_in())

    assert (status, chunks_read) == (429, 0)
    assert USER_BUSY in reply


def test_unchecked_uploads_follow_their_own_limit(hosted, workspace, monkeypatch):
    monkeypatch.setattr(settings, "max_upload_bytes", 1024 * 1024)
    monkeypatch.setattr(settings, "max_unchecked_upload_bytes", 2 * 1024 * 1024)

    status, reply, _ = _post_endless_body(UPLOAD, FORM | _sign_in(), query="kind=any")

    assert status == 413
    assert "2 MB limit" in reply


def test_a_local_install_takes_unchecked_files_of_any_size(client, monkeypatch):
    monkeypatch.setattr(settings, "max_upload_bytes", 1024)

    reply = client.post(f"{UPLOAD}?kind=any", files={"file": ("big.bin", b"x" * 300_000)})

    assert reply.status_code == 200


def test_an_upload_counts_once_against_the_rate_limit(hosted, client, monkeypatch):
    monkeypatch.setattr(settings, "rate_limit_per_minute", 2)

    replies = [
        client.post(f"{UPLOAD}?kind=any", files={"file": ("a.bin", b"x")}, headers=_sign_in())
        for _ in range(3)
    ]

    assert [reply.status_code for reply in replies] == [200, 200, 429]


@pytest.mark.parametrize(
    "metadata, status",
    [({"email_verified": False}, 403), ({"email_verified": True}, 200), ({}, 200), (None, 200)],
)
def test_an_invited_address_must_be_confirmed(hosted, client, monkeypatch, metadata, status):
    monkeypatch.setattr(settings, "allowed_emails", ["alice@x.com"])
    login = _sign_in(email="alice@x.com", user_metadata=metadata)

    reply = client.get("/api/v1/session", headers=login)

    assert reply.status_code == status
    if status == 403:
        assert reply.json()["detail"] == EMAIL_UNCONFIRMED


def test_the_rate_limiter_forgets_users_who_left(monkeypatch):
    clock = [1000.0]
    monkeypatch.setattr(auth_service.time, "monotonic", lambda: clock[0])
    limiter = RateLimiter()
    for number in range(50):
        limiter.allow(f"user-{number}", 5)
    clock[0] += RATE_WINDOW_SECONDS + 1

    assert limiter.allow("alice", 5)
    assert list(limiter._hits) == ["alice"]


def _hold(slots: WorkSlots, owner: str, release: asyncio.Event, started: list | None = None) -> asyncio.Task:
    async def work():
        async with slots.hold(owner):
            if started is not None:
                started.append(owner)
            await release.wait()

    return asyncio.create_task(work())


def test_one_user_cannot_take_every_slot(monkeypatch):
    monkeypatch.setattr(work_slots, "WAIT_SECONDS", 0)

    async def scenario():
        slots, release = WorkSlots(total=3, per_user=2), asyncio.Event()
        running = [_hold(slots, "alice", release) for _ in range(2)]
        await asyncio.sleep(0)
        with pytest.raises(HTTPException) as own_limit:
            async with slots.hold("alice"):
                pass
        running.append(_hold(slots, "bob", release))
        await asyncio.sleep(0)
        with pytest.raises(HTTPException) as shared_limit:
            async with slots.hold("carol"):
                pass
        release.set()
        await asyncio.gather(*running)
        async with slots.hold("carol"):
            pass
        return own_limit.value, shared_limit.value, slots._running

    own_limit, shared_limit, left_over = asyncio.run(scenario())

    assert (own_limit.status_code, own_limit.detail) == (429, USER_BUSY)
    assert (shared_limit.status_code, shared_limit.detail) == (503, SERVER_BUSY)
    assert not left_over


def test_a_request_waits_for_its_turn():
    async def scenario():
        slots, release = WorkSlots(total=1, per_user=1), asyncio.Event()
        first = _hold(slots, "alice", release)
        await asyncio.sleep(0)
        second = _hold(slots, "bob", release)
        await asyncio.sleep(0.1)
        assert not second.done()
        assert slots._running == {"alice": 1}
        release.set()
        await asyncio.wait_for(asyncio.gather(first, second), timeout=2)

    asyncio.run(scenario())


def test_a_full_queue_refuses_at_once(monkeypatch):
    monkeypatch.setattr(work_slots, "MAX_WAITING", 1)

    async def scenario():
        slots, release = WorkSlots(total=1, per_user=1), asyncio.Event()
        held = [_hold(slots, "alice", release), _hold(slots, "bob", release)]
        await asyncio.sleep(0.1)
        started = time.monotonic()
        with pytest.raises(HTTPException):
            async with slots.hold("carol"):
                pass
        assert time.monotonic() - started < 1
        release.set()
        await asyncio.gather(*held)

    asyncio.run(scenario())


def test_one_user_cannot_fill_the_queue(monkeypatch):
    monkeypatch.setattr(work_slots, "MAX_WAITING_PER_USER", 1)

    async def scenario():
        slots, release = WorkSlots(total=1, per_user=1), asyncio.Event()
        held = [_hold(slots, "alice", release) for _ in range(2)]
        await asyncio.sleep(0.1)
        with pytest.raises(HTTPException):
            await asyncio.wait_for(slots.hold("alice").__aenter__(), timeout=1)
        held.append(_hold(slots, "bob", release))
        await asyncio.sleep(0.1)
        assert list(slots._waiting.values()) == ["alice", "bob"]
        release.set()
        await asyncio.gather(*held)

    asyncio.run(scenario())


def test_a_user_with_nothing_running_goes_before_earlier_requests_of_others():
    async def scenario():
        slots, started = WorkSlots(total=2, per_user=2), []
        first, second = asyncio.Event(), asyncio.Event()
        held = [_hold(slots, "alice", first), _hold(slots, "alice", second)]
        await asyncio.sleep(0)
        held += [_hold(slots, "alice", second, started) for _ in range(3)]
        await asyncio.sleep(0.1)
        held.append(_hold(slots, "bob", second, started))
        await asyncio.sleep(0.1)
        assert started == []
        first.set()
        await asyncio.sleep(0.2)
        assert started == ["bob"]
        second.set()
        await asyncio.gather(*held)

    asyncio.run(scenario())


def test_a_request_whose_page_was_closed_leaves_the_queue():
    async def has_left():
        return True

    async def scenario():
        slots, release = WorkSlots(total=1, per_user=1), asyncio.Event()
        held = _hold(slots, "alice", release)
        await asyncio.sleep(0)
        with pytest.raises(work_slots.CallerLeft):
            async with slots.hold("alice", has_left):
                pass
        assert not slots._waiting
        release.set()
        await held

    asyncio.run(scenario())


@pytest.fixture
def merge_at_once(client, monkeypatch, make_pdf):
    """Runs several slow merges at once. Returns their statuses and how many ran together."""

    def _run(calls: int, login: dict[str, str]) -> tuple[list[int], int]:
        file_ids = [
            client.post(
                UPLOAD, files={"file": ("a.pdf", make_pdf(f"{name}.pdf").read_bytes())}, headers=login
            ).json()["file_id"]
            for name in "ab"
        ]
        at_once = []
        running = 0
        counting = threading.Lock()

        def slow_merge(output_path, **_inputs):
            nonlocal running
            with counting:
                running += 1
                at_once.append(running)
            time.sleep(0.2)
            with counting:
                running -= 1
            raise ValidationError("Stopped by the test.")

        monkeypatch.setattr("app.api.v1.tools.merge.merge_pdf_processor.process", slow_merge)
        statuses = []

        def merge():
            body = {"file_ids": file_ids, "output_filename": "out.pdf"}
            statuses.append(client.post(MERGE, json=body, headers=login).status_code)

        callers = [threading.Thread(target=merge) for _ in range(calls)]
        for caller in callers:
            caller.start()
        for caller in callers:
            caller.join()
        return statuses, max(at_once)

    return _run


def test_tools_run_only_as_many_at_once_as_allowed(hosted, merge_at_once, monkeypatch):
    monkeypatch.setattr(work_slots, "job_slots", WorkSlots(total=4, per_user=2))

    statuses, at_once = merge_at_once(5, _sign_in())

    assert statuses == [400] * 5
    assert at_once == 2
    assert not work_slots.job_slots._running


def test_a_local_install_has_no_work_limit(merge_at_once, monkeypatch):
    monkeypatch.setattr(work_slots, "WAIT_SECONDS", 0)
    monkeypatch.setattr(work_slots, "job_slots", WorkSlots(total=1, per_user=1))

    statuses, at_once = merge_at_once(4, {})

    assert statuses == [400] * 4
    assert at_once > 1


@pytest.fixture
def video_server():
    """Serves /sized with its length, /unsized without one, and /slow a little at a time."""

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.send_header("Content-Type", "video/mp4")
            if self.path == "/sized":
                self.send_header("Content-Length", str(len(CHUNK) * 400))
            self.end_headers()
            try:
                for _ in range(400):
                    self.wfile.write(CHUNK if self.path != "/slow" else CHUNK[:2048])
                    self.server.sent += 1
                    if self.path == "/slow":
                        time.sleep(0.05)
            except OSError:
                pass

        def log_message(self, *_args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.sent = 0
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield server
    server.shutdown()


def _download(server, path, target_dir, seconds=30.0):
    options = {"quiet": True, "noprogress": True, "outtmpl": str(target_dir / "download.%(ext)s")}
    entry = {
        "id": "1",
        "title": "clip",
        "extractor": "test",
        "url": f"http://127.0.0.1:{server.server_port}{path}",
        "ext": "mp4",
    }
    with social_video_service._limited_downloader(options, seconds) as downloader:
        downloader.process_ie_result(entry, download=True)


@pytest.mark.parametrize("path", ["/sized", "/unsized"])
def test_a_download_is_stopped_at_the_size_limit(video_server, tmp_path, monkeypatch, path):
    monkeypatch.setattr(social_video_service, "MAX_DOWNLOAD_BYTES", 2 * 1024 * 1024)

    with pytest.raises(ValidationError, match="limit, so it was stopped"):
        _download(video_server, path, tmp_path)

    stored = sum(part.stat().st_size for part in tmp_path.iterdir())
    assert stored <= 4 * 1024 * 1024


def test_a_download_under_the_limit_is_saved(video_server, tmp_path):
    _download(video_server, "/sized", tmp_path)

    assert (tmp_path / "download.mp4").stat().st_size == len(CHUNK) * 400


def test_a_download_that_drips_is_stopped(video_server, tmp_path):
    started = time.monotonic()

    with pytest.raises(ValidationError, match="took too long"):
        _download(video_server, "/slow", tmp_path, seconds=1)

    assert time.monotonic() - started < 5


def test_a_lookup_out_of_time_opens_no_further_address(video_server):
    with social_video_service._limited_downloader({"quiet": True}, -1) as downloader:
        with pytest.raises(ValidationError, match="took too long"):
            downloader.urlopen(f"http://127.0.0.1:{video_server.server_port}/sized")

    assert video_server.sent == 0


@pytest.mark.parametrize(
    "address",
    [
        "http://169.254.169.254/latest/meta-data",
        "https://evil.test/cover.jpg",
        "https://i.pinimg.com.evil.test/cover.jpg",
        "http://i.pinimg.com/cover.jpg",
        "file:///etc/passwd",
        "",
        None,
    ],
)
def test_a_preview_comes_only_from_the_platforms_own_servers(monkeypatch, address):
    monkeypatch.setattr(
        social_video_service, "_open_checked", lambda *_args, **_options: pytest.fail("It was opened.")
    )

    assert social_video_service._fetch_thumbnail(address) is None


def _pdf_with_page(path, width, height, pages=1):
    writer = PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=width, height=height)
    with path.open("wb") as sink:
        writer.write(sink)
    return path


def _redact(source, target, page_count=1):
    return redact_pdf_processor.process(
        target,
        input_path=source,
        boxes=[
            RedactBox(page=number, x=0.4, y=0.4, width=0.2, height=0.2) for number in range(1, page_count + 1)
        ],
        terms=[],
        match_case=False,
    )


def test_a_giant_page_is_refused_before_it_is_rendered(tmp_path):
    giant = _pdf_with_page(tmp_path / "giant.pdf", 14_400, 14_400)

    with pytest.raises(ValidationError, match="Page 1 is too large"):
        pdf_to_image_processor.process(tmp_path / "out.jpg", input_path=giant, dpi=300)


@pytest.mark.parametrize("size", [(0.001, 48_000_000), (48_000_000, 0.001)])
def test_a_hair_thin_page_counts_as_it_is_rendered(tmp_path, size):
    thin = _pdf_with_page(tmp_path / "thin.pdf", *size)

    with pytest.raises(ValidationError, match="Page 1 is too large"):
        pdf_to_image_processor.process(tmp_path / "out.jpg", input_path=thin, dpi=150)
    with pytest.raises(ValidationError, match="Page 1 is too large"):
        _redact(thin, tmp_path / "out.pdf")


def test_a_poster_is_redacted_at_a_lower_resolution(tmp_path):
    poster = _pdf_with_page(tmp_path / "poster.pdf", 5_000, 7_000)

    result = _redact(poster, tmp_path / "out.pdf")

    page = PdfReader(result.output_path).pages[0]
    assert (float(page.mediabox.width), float(page.mediabox.height)) == pytest.approx((5_000, 7_000), abs=1)
    image = page.images[0].image.convert("L")
    assert 60_000_000 < image.width * image.height <= 80_000_000
    assert image.getpixel((image.width // 2, image.height // 2)) < 20
    assert image.getpixel((image.width // 10, image.height // 10)) > 235


def test_a_very_long_page_is_redacted_at_a_lower_resolution(tmp_path):
    receipt = _pdf_with_page(tmp_path / "receipt.pdf", 390, 30_000)

    result = _redact(receipt, tmp_path / "out.pdf")

    assert float(PdfReader(result.output_path).pages[0].mediabox.height) == pytest.approx(30_000, abs=2)


@pytest.mark.parametrize(
    ("on_all_pages", "on_the_page"),
    [
        ({"/MediaBox": [0, 0, 595, 842]}, {}),
        ({"/MediaBox": [0, 0, 595, 842], "/CropBox": [50, 60, 400, 700]}, {}),
        ({}, {"/MediaBox": [0, 0, 595, 842], "/CropBox": [-100, -100, 900, 1100]}),
        ({"/MediaBox": [0, 0, 595, 842]}, {"/Rotate": 90}),
    ],
    ids=["size inherited", "crop inherited", "crop larger than the page", "rotated"],
)
def test_a_found_word_is_gone_however_the_page_size_is_given(tmp_path, on_all_pages, on_the_page):
    writer = PdfWriter()
    page = writer.add_blank_page(100, 100)
    del page["/MediaBox"]
    for target, boxes in ((writer.root_object["/Pages"], on_all_pages), (page, on_the_page)):
        for name, value in boxes.items():
            numbers = [NumberObject(number) for number in value] if isinstance(value, list) else None
            target[NameObject(name)] = ArrayObject(numbers) if numbers else NumberObject(value)
    page[NameObject("/Resources")] = DictionaryObject(
        {
            NameObject("/Font"): DictionaryObject(
                {
                    NameObject("/F1"): DictionaryObject(
                        {
                            NameObject("/Type"): NameObject("/Font"),
                            NameObject("/Subtype"): NameObject("/Type1"),
                            NameObject("/BaseFont"): NameObject("/Helvetica"),
                        }
                    )
                }
            )
        }
    )
    content = StreamObject()
    content.set_data(b"BT 1 0 0 rg /F1 20 Tf 100 500 Td (Secretword) Tj ET")
    page[NameObject("/Contents")] = writer._add_object(content)
    source = tmp_path / "source.pdf"
    writer.write(source)

    def red_pixels(path):
        rendered = pdf_to_image_processor.process(tmp_path / f"{path.stem}.png", input_path=path, image_format="png")
        with Image.open(rendered.output_path) as image:
            return sum(red > 150 and green < 100 for red, green, _ in image.convert("RGB").getdata())

    assert red_pixels(source) > 100
    result = redact_pdf_processor.process(tmp_path / "out.pdf", input_path=source, terms=["Secretword"])
    assert red_pixels(result.output_path) == 0


def test_a_large_photo_made_into_a_pdf_can_be_redacted(tmp_path):
    photo = tmp_path / "photo.jpg"
    Image.new("RGB", (8_000, 6_000), "white").save(photo)
    as_pdf = jpg_to_pdf_processor.process(tmp_path / "photo.pdf", input_paths=[photo]).output_path

    result = _redact(as_pdf, tmp_path / "out.pdf")

    before, after = (PdfReader(path).pages[0].mediabox for path in (as_pdf, result.output_path))
    assert (float(after.width), float(after.height)) == pytest.approx(
        (float(before.width), float(before.height)), abs=1
    )


def test_many_large_pages_share_the_limit(tmp_path, monkeypatch):
    monkeypatch.setattr(redact_pdf, "MAX_TOTAL_PIXELS", 40_000_000)
    posters = _pdf_with_page(tmp_path / "posters.pdf", 5_000, 7_000, pages=4)

    result = _redact(posters, tmp_path / "out.pdf", page_count=4)

    images = [page.images[0].image for page in PdfReader(result.output_path).pages]
    assert 30_000_000 < sum(image.width * image.height for image in images) <= 40_000_000


def test_many_large_pages_are_refused_together(tmp_path):
    a3_pages = _pdf_with_page(tmp_path / "many.pdf", 842, 1191, pages=40)

    with pytest.raises(ValidationError, match="too much for one run"):
        pdf_to_image_processor.process(tmp_path / "out.zip", input_path=a3_pages, dpi=600)


def test_an_a4_page_still_converts_at_the_highest_quality(tmp_path):
    a4_page = _pdf_with_page(tmp_path / "page.pdf", 595, 842)

    result = pdf_to_image_processor.process(tmp_path / "out.jpg", input_path=a4_page, dpi=600)

    assert result.output_path.stat().st_size > 0


def test_the_access_log_hides_download_tokens(monkeypatch, caplog):
    monkeypatch.setattr(settings, "audit_log_file", None)
    handlers = logging.getLogger().handlers[:]
    configure_logging()
    configure_logging()
    logging.getLogger().handlers = handlers
    access_log = logging.getLogger("uvicorn.access")
    record = access_log.makeRecord(
        "uvicorn.access",
        logging.INFO,
        "",
        0,
        '%s - "%s %s HTTP/%s" %d',
        ("1.2.3.4:5", "GET", "/api/v1/results/a/download?token=17.abc&preview=true", "1.1", 200),
        None,
    )

    access_log.filter(record)

    assert record.getMessage() == '1.2.3.4:5 - "GET /api/v1/results/a/download?token=[hidden]&preview=true HTTP/1.1" 200'
    assert len(access_log.filters) == 1


def _dash_manifest(recording, before="", tag="MPD", profile="urn:mpeg:dash:profile:isoff-on-demand:2011"):
    return (
        f'{before}<{tag} xmlns="urn:mpeg:dash:schema:mpd:2011" profiles="{profile}" type="static"'
        ' mediaPresentationDuration="PT1S"><Period><AdaptationSet contentType="video"><Representation id="0"'
        ' mimeType="video/mp4" codecs="avc1" width="320" height="240" bandwidth="1000">'
        f"<BaseURL>{recording}</BaseURL></Representation></AdaptationSet></Period></{tag}>"
    )


#: File name and content of playlists that make ffmpeg open `recording`, wherever it is.
PLAYLISTS = {
    "hls": lambda recording: (
        "list.m3u8",
        f"#EXTM3U\n#EXT-X-TARGETDURATION:9\n#EXTINF:1.0,\n{recording}\n#EXT-X-ENDLIST\n",
    ),
    "dash": lambda recording: ("clip.mp4", _dash_manifest(recording)),
    "dash after blanks": lambda recording: ("clip.mp4", _dash_manifest(recording, before="\n" * 9_000)),
    "dash after a comment": lambda recording: ("clip.mp4", _dash_manifest(recording, before="<!--G-->")),
    "dash in small letters": lambda recording: ("clip.mp4", _dash_manifest(recording, tag="mpd")),
    "dash for 3GPP": lambda recording: (
        "clip.mp4",
        _dash_manifest(recording, profile="urn:3GPP:PSS:profile:DASH10"),
    ),
    "ffconcat": lambda recording: ("clip.mp4", f"ffconcat version 1.0\nfile {recording.name}\n"),
}


def _ffmpeg_opens(path) -> bool:
    command = [imageio_ffmpeg.get_ffmpeg_exe(), "-nostdin", "-v", "error", "-i", str(path), "-f", "null", "-"]
    return subprocess.run(command, capture_output=True, timeout=30).returncode == 0


@pytest.mark.parametrize("kind", PLAYLISTS)
def test_a_playlist_cannot_open_other_files_on_the_server(tmp_path, make_video, kind):
    recording = make_video("private.mp4" if "dash" in kind else "private.ts", seconds=1, audio=True)
    name, content = PLAYLISTS[kind](recording)
    playlist = tmp_path / name
    playlist.write_text(content)
    assert _ffmpeg_opens(playlist), "This playlist does not work, so refusing it would prove nothing."

    for inspect in (validation_service.inspect_video, validation_service.inspect_audio):
        with pytest.raises(ValidationError, match="playlist"):
            inspect(playlist)


@pytest.mark.parametrize("words", ["#EXTM3U\n#EXT-X-TARGETDURATION:9\n", "ffconcat version 1.0\n"])
def test_a_playlist_behind_an_audio_tag_is_refused(tmp_path, words):
    song = tmp_path / "song.mp3"
    song.write_bytes(b"ID3\x03\x00\x00\x00\x00\x00\x1e" + b" " * 30 + words.encode())

    with pytest.raises(ValidationError, match="playlist"):
        validation_service.inspect_audio(song)


def test_a_song_whose_comment_names_a_playlist_is_accepted(tmp_path, make_video):
    song = tmp_path / "song.mp3"
    command = [imageio_ffmpeg.get_ffmpeg_exe(), "-nostdin", "-v", "error", "-i", str(make_video(audio=True))]
    subprocess.run([*command, "-vn", "-metadata", "comment=#EXTM3U ffconcat version 1.0", str(song)], check=True)

    assert validation_service.inspect_audio(song).duration > 0


def test_a_camcorder_clip_that_starts_like_a_manifest_is_accepted(tmp_path, make_video):
    clip = tmp_path / "clip.mts"
    command = [imageio_ffmpeg.get_ffmpeg_exe(), "-nostdin", "-v", "error", "-i", str(make_video(audio=True))]
    subprocess.run(
        [*command, "-c:v", "libx264", "-c:a", "ac3", "-mpegts_m2ts_mode", "1", str(clip)], check=True
    )
    # Every packet of an .mts file starts with a clock, so its first byte can be any character.
    with clip.open("r+b") as handle:
        handle.write(b"<")

    assert validation_service.inspect_video(clip).width == 320
    assert validation_service.inspect_audio(clip).duration > 0
