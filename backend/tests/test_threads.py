"""Threads video download: link forms, reading the page, and saving the videos.

Hermetic: the page is made here in the shape Threads serves, and no address is opened.
"""

import io
import json
import urllib.error
import urllib.request
import zipfile

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import social_video_service, threads_service
from app.services.validation_service import ValidationError

POST = "https://www.threads.com/@someone/post/Dabc_123-xY"
CODE = "Dabc_123-xY"
CDN = "https://instagram.fxyz1-1.fna.fbcdn.net"


def _video(name="one", width=720, height=1280, host=CDN):
    return {
        "media_type": 2,
        "video_versions": [
            {"type": kind, "url": f"{host}/{name}-{kind}.mp4", "width": width, "height": height}
            for kind in (101, 102, 103)
        ],
        "image_versions2": {"candidates": [{"url": f"{CDN}/{name}.jpg", "width": 720, "height": 1280}]},
    }


PHOTO = {
    "media_type": 1,
    "video_versions": None,
    "image_versions2": {"candidates": [{"url": f"{CDN}/photo.jpg", "width": 10, "height": 10}]},
}


def _post(media=None, code=CODE, **fields):
    return {
        "code": code,
        "media_type": 19,
        "caption": {"text": "First line\nsecond line"},
        "user": {"username": "someone"},
        "video_versions": None,
        "carousel_media": None,
    } | (media or {}) | fields


def _page(*posts):
    """Threads' page: several JSON blocks, the posts deep inside one of them."""
    data = {"require": [["x", [{"thread_items": [{"post": post}]} for post in posts]]]}
    return (
        '<html><script type="application/json" data-sjs>{"other": 1}</script>'
        f'<script type="application/json" data-content-len="9" data-sjs>{json.dumps(data)}</script></html>'
    )


@pytest.fixture
def client(workspace):
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(autouse=True)
def nothing_kept(monkeypatch):
    social_video_service._kept_metadata.clear()
    monkeypatch.setattr(social_video_service, "_peek", lambda url: (1000, 5))


@pytest.fixture
def serve(monkeypatch):
    """Serve this page for every lookup, and count the lookups."""
    asked = []

    def use(page):
        def fetch(code):
            asked.append(code)
            return page

        monkeypatch.setattr(threads_service, "_fetch_page", fetch)
        return asked

    return use


@pytest.fixture
def serve_files(monkeypatch):
    """Answer every media address with these bytes, and record the addresses."""
    asked = []

    def use(content):
        def opener(request, timeout):
            asked.append(request.full_url)
            return io.BytesIO(content)

        monkeypatch.setattr(social_video_service, "_open_checked", opener)
        return asked

    return use


# --- Links ---


@pytest.mark.parametrize(
    "url",
    [
        POST,
        f"{POST}?xmt=AQF0abc",
        f"{POST}/media",
        f"www.threads.com/@someone/post/{CODE}",
        f"https://threads.net/@some.one/post/{CODE}",
        f"https://www.threads.net/t/{CODE}/",
        f"  https://THREADS.com/t/{CODE}  ",
    ],
)
def test_every_form_of_a_post_link_is_read(url):
    assert threads_service.post_code(url) == CODE


@pytest.mark.parametrize(
    "url, message",
    [
        ("", "Paste a Threads link"),
        ("ftp://www.threads.com/t/abcdef", "Only http and https"),
        ("https://threads.com.evil.test/t/abcdef", "Only Threads links"),
        ("https://evil.test/https://www.threads.com/t/abcdef", "Only Threads links"),
        ("https://www.threads.com@evil.test/t/abcdef", "Only Threads links"),
        ("http://169.254.169.254/t/abcdef", "Only Threads links"),
        ("https://[bad/t/abcdef", "does not look like a link"),
        ("https://www.threads.com/@someone", "not one Threads post"),
        ("https://www.threads.com/t/..%2f..%2flogin", "not one Threads post"),
        ("https://www.threads.com/@someone/post/a b", "not one Threads post"),
    ],
)
def test_anything_else_is_refused(url, message):
    with pytest.raises(ValidationError, match=message):
        threads_service.post_code(url)


@pytest.mark.parametrize(
    "target, followed",
    [
        (f"https://www.threads.com/@someone/post/{CODE}", True),
        ("https://evil.test/post", False),
        ("http://www.threads.com/post", False),
        ("https://www.threads.com:8443/post", False),
        ("https://www.threads.com@evil.test/post", False),
    ],
)
def test_a_redirect_is_followed_only_to_threads(target, followed):
    request = urllib.request.Request(f"https://www.threads.com/t/{CODE}")

    answer = threads_service._StayOnThreads().redirect_request(request, None, 301, "Moved", {}, target)

    assert (answer is not None) is followed


# --- Reading the page ---


def test_a_video_post_is_described(serve):
    serve(_page(_post(code="Dother12345"), _post(_video())))

    info = threads_service.probe(POST)

    assert (info.title, info.uploader, info.size_bytes, info.duration) == ("First line", "someone", 1000, 5)
    assert info.items == [social_video_service.PostItem(kind="video", width=720, height=1280)]
    assert info.direct_urls == [f"{CDN}/one-101.mp4"]
    assert info.thumbnail == f"{CDN}/one.jpg"


def test_only_this_posts_videos_are_taken(serve):
    """The page also holds replies and other posts, which often have videos of their own."""
    serve(_page(_post(_video("reply"), code="Dreply12345"), _post(_video("mine"))))

    assert threads_service.probe(POST).direct_urls == [f"{CDN}/mine-101.mp4"]


def test_a_carousel_gives_its_videos_and_skips_its_photos(serve):
    serve(_page(_post({"carousel_media": [PHOTO, _video("a"), _video("b")]})))

    assert threads_service.probe(POST).direct_urls == [f"{CDN}/a-101.mp4", f"{CDN}/b-101.mp4"]


def test_a_shared_instagram_video_is_found(serve):
    serve(_page(_post(text_post_app_info={"linked_inline_media": _video("linked")})))

    assert threads_service.probe(POST).direct_urls == [f"{CDN}/linked-101.mp4"]


def test_the_sharpest_version_is_taken(serve):
    video = _video()
    video["video_versions"][1] |= {"width": 1080, "height": 1920}
    serve(_page(_post(video)))

    info = threads_service.probe(POST)

    assert info.direct_urls == [f"{CDN}/one-102.mp4"]
    assert info.items[0].height == 1920


@pytest.mark.parametrize("media", [{}, {"carousel_media": [PHOTO]}])
def test_a_post_without_video_says_so(serve, media):
    serve(_page(_post(media)))

    with pytest.raises(ValidationError, match="has no video"):
        threads_service.probe(POST)


@pytest.mark.parametrize("page", ["", "<html>Log in</html>", _page(_post(_video(), code="Dother12345"))])
def test_a_post_missing_from_the_page_is_explained(serve, page):
    serve(page)

    with pytest.raises(ValidationError, match="could not be read"):
        threads_service.probe(POST)


def test_broken_data_in_the_page_is_passed_over(serve):
    broken = f'<script type="application/json">{{"code": "{CODE}", </script>'
    serve(broken + _page(_post(_video())))

    assert threads_service.probe(POST).items


@pytest.mark.parametrize("status, message", [(429, "refusing requests"), (404, "unavailable")])
def test_refusals_become_readable(monkeypatch, status, message):
    def refuse(code):
        raise urllib.error.HTTPError("https://www.threads.com", status, "no", {}, None)

    monkeypatch.setattr(threads_service, "_fetch_page", refuse)

    with pytest.raises(ValidationError, match=message):
        threads_service.probe(POST)


def test_a_page_past_the_limit_is_not_read(monkeypatch):
    monkeypatch.setattr(threads_service, "MAX_PAGE_BYTES", 10)
    monkeypatch.setattr(threads_service, "_open_page", lambda request, timeout: io.BytesIO(b"x" * 11))

    with pytest.raises(ValidationError, match="too large"):
        threads_service.probe(POST)


# --- Downloads ---


def test_videos_are_saved_in_order_from_one_lookup(tmp_path, serve, serve_files):
    lookups = serve(_page(_post({"carousel_media": [_video("a"), PHOTO, _video("b")]})))
    addresses = serve_files(b"video")

    threads_service.probe(POST)
    saved = threads_service.download(f"https://threads.net/t/{CODE}", tmp_path)

    assert [path.name for path in saved] == ["01.mp4", "02.mp4"]
    assert [path.read_bytes() for path in saved] == [b"video", b"video"]
    assert addresses == [f"{CDN}/a-101.mp4", f"{CDN}/b-101.mp4"]
    assert lookups == [CODE]


def test_a_video_on_another_host_is_never_fetched(tmp_path, serve, serve_files):
    serve(_page(_post(_video(host="https://fbcdn.net.evil.test"))))
    addresses = serve_files(b"video")

    assert threads_service.probe(POST).direct_urls == []
    with pytest.raises(ValidationError, match="unexpected host"):
        threads_service.download(POST, tmp_path)
    assert not any("evil.test" in address for address in addresses)


def test_a_download_stops_at_the_size_limit(tmp_path, serve, serve_files, monkeypatch):
    serve(_page(_post(_video())))
    serve_files(b"x" * 100)
    monkeypatch.setattr(social_video_service, "MAX_DOWNLOAD_BYTES", 99)

    with pytest.raises(ValidationError, match="limit"):
        threads_service.download(POST, tmp_path)


# --- API ---


def test_the_info_endpoint_lists_the_videos(client, serve):
    serve(_page(_post(_video())))

    body = client.post("/api/v1/tools/threads-info", json={"url": POST}).json()

    assert body["filename"] == "First_line.mp4"
    assert body["items"] == [{"kind": "video", "width": 720, "height": 1280}]
    assert body["direct_urls"] == [f"{CDN}/one-101.mp4"]


def test_one_video_downloads_as_an_mp4(client, serve, serve_files, make_video):
    serve(_page(_post(_video())))
    serve_files(make_video("source.mp4", seconds=1.0).read_bytes())

    body = client.post("/api/v1/tools/threads-download", json={"url": POST}).json()

    assert body["filename"] == "First_line.mp4"
    assert body["details"]["Source"] == "Threads"
    assert body["details"]["Items"] == "1 video"


def test_several_videos_download_as_a_zip(client, serve, serve_files, make_video):
    serve(_page(_post({"carousel_media": [_video("a"), _video("b")]})))
    serve_files(make_video("source.mp4", seconds=1.0).read_bytes())

    body = client.post("/api/v1/tools/threads-download", json={"url": POST}).json()
    archive = client.get(f"/api/v1/results/{body['result_id']}/download")

    assert body["filename"] == "First_line.zip"
    assert zipfile.ZipFile(io.BytesIO(archive.content)).namelist() == ["01.mp4", "02.mp4"]


def test_a_file_that_is_not_a_video_is_not_handed_over(client, serve, serve_files):
    serve(_page(_post(_video())))
    serve_files(b"not a video")

    response = client.post("/api/v1/tools/threads-download", json={"url": POST})

    assert response.status_code == 400
    assert "Threads did not return a playable video" in response.json()["detail"]
