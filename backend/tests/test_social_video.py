"""Pinterest and Instagram Reels download tests.

Hermetic: yt-dlp is replaced with a fake, and the pin.it
redirect is stubbed, so nothing here touches the network.
"""

import base64
import hmac
import io
import shutil
import struct
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from pydantic import SecretStr

from app.config import settings
from app.main import app
from app.processors.social_video_download import (
    instagram_post_download_processor,
    social_video_download_processor,
)
from app.services import social_video_service
from app.services.social_video_service import INSTAGRAM, PINTEREST
from app.services.validation_service import ValidationError


REEL = "https://www.instagram.com/reel/a/"
REAL_PEEK = social_video_service._peek
CDN = "https://scontent.cdninstagram.com/v/photo"


@pytest.fixture
def client(workspace):
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(autouse=True)
def nothing_kept_and_no_network(monkeypatch):
    social_video_service._kept_metadata.clear()
    monkeypatch.setattr(social_video_service, "_peek", lambda url: (1000, 38))


class FakeYDL:
    """Stands in for yt_dlp.YoutubeDL and records the options it was given."""

    info: dict = {}
    #: How often the platform was asked for a post's details.
    lookups = 0
    raised: Exception | None = None
    last_options: dict = {}
    #: Called with the options on a downloading extract_info, to write files.
    on_download = None

    def __init__(self, options):
        type(self).last_options = options

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def urlopen(self, request):
        raise AssertionError("The stand-in never opens an address.")

    def extract_info(self, url, download=False):
        if type(self).raised:
            raise type(self).raised
        if download and type(self).on_download:
            type(self).on_download(type(self).last_options)
        type(self).lookups += 1
        return type(self).info

    def sanitize_info(self, info):
        return dict(info)

    def process_ie_result(self, info, download):
        if type(self).raised:
            raise type(self).raised
        type(self).on_download(type(self).last_options)


@pytest.fixture
def fake_ydl(monkeypatch):
    import yt_dlp

    FakeYDL.info = {
        "id": "123",
        "title": "A Test Reel",
        "uploader": "someone",
        "duration": 15,
        "thumbnail": None,
        "formats": [
            {"height": 1280, "width": 720, "vcodec": "avc1", "acodec": "none"},
            {"height": None, "vcodec": "none", "acodec": "mp4a.40.2"},
        ],
    }
    FakeYDL.raised = None
    FakeYDL.lookups = 0
    FakeYDL.last_options = {}
    FakeYDL.on_download = None
    monkeypatch.setattr(yt_dlp, "YoutubeDL", FakeYDL)
    monkeypatch.setattr(social_video_service, "_fetch_thumbnail", lambda url: None)
    return FakeYDL


def _fake_download_from(source: Path):
    def fake_download(platform, url, target_dir):
        produced = Path(target_dir) / "download.mp4"
        shutil.copy(source, produced)
        return produced

    return fake_download


# --- URL validation: these endpoints take a URL, so they must not fetch anything ---


@pytest.mark.parametrize(
    "url",
    [
        "https://www.pinterest.com/pin/123456789/",
        "https://in.pinterest.com/pin/123456789/",
        "https://pinterest.co.uk/pin/123/",
        "pinterest.com/pin/123/",
    ],
)
def test_pinterest_urls_are_accepted(url):
    assert social_video_service.validate_url(PINTEREST, url).startswith("http")


@pytest.mark.parametrize(
    "url",
    [
        "https://www.instagram.com/reel/AbC123/",
        "https://instagram.com/reels/AbC123/",
        "https://www.instagram.com/p/AbC123/",
    ],
)
def test_instagram_urls_are_accepted(url):
    assert social_video_service.validate_url(INSTAGRAM, url).startswith("http")


HOSTILE_URLS = [
    "https://evil.test/pin/123",
    "https://pinterest.com.evil.test/pin/123",
    "https://instagram.com.evil.test/reel/abc",
    "https://evilpinterest.com/pin/123",
    "http://127.0.0.1:8000/health",
    "http://169.254.169.254/latest/meta-data/",
    "file:///etc/passwd",
    "https://www.youtube.com/watch?v=abc",
]


@pytest.mark.parametrize("platform", [PINTEREST, INSTAGRAM])
@pytest.mark.parametrize("url", HOSTILE_URLS)
def test_other_hosts_are_refused(platform, url):
    """An unrestricted fetcher on localhost would be a request-forgery hole."""
    with pytest.raises(ValidationError):
        social_video_service.validate_url(platform, url)


def test_each_platform_refuses_the_other():
    with pytest.raises(ValidationError, match="Only Pinterest links"):
        social_video_service.validate_url(PINTEREST, "https://www.instagram.com/reel/abc/")
    with pytest.raises(ValidationError, match="Only Instagram links"):
        social_video_service.validate_url(INSTAGRAM, "https://www.pinterest.com/pin/1/")


def test_an_empty_url_is_refused():
    with pytest.raises(ValidationError, match="Paste a Pinterest link"):
        social_video_service.validate_url(PINTEREST, "  ")


class FakeRedirect:
    """Stands in for http.client.HTTPSConnection, answering from a host map."""

    locations: dict[str, str | None] = {}

    def __init__(self, host, timeout=None):
        self.host = host

    def request(self, method, path, headers=None):
        self.key = f"{self.host}{path}"

    def getresponse(self):
        location = type(self).locations.get(self.key)

        class Response:
            def getheader(self, name):
                return location

        return Response()

    def close(self):
        pass


@pytest.fixture
def fake_redirect(monkeypatch):
    monkeypatch.setattr(social_video_service.http.client, "HTTPSConnection", FakeRedirect)
    return FakeRedirect


def test_a_pin_it_share_link_resolves_to_the_pin(fake_redirect):
    fake_redirect.locations = {
        "pin.it/abc": "https://api.pinterest.com/url_shortener/abc/redirect/",
        "api.pinterest.com/url_shortener/abc/redirect/": "https://www.pinterest.com/pin/1/",
    }

    resolved = social_video_service.validate_url(PINTEREST, "https://pin.it/abc")

    assert resolved == "https://www.pinterest.com/pin/1/"


def test_a_pin_it_link_that_redirects_off_pinterest_is_refused(fake_redirect):
    fake_redirect.locations = {"pin.it/abc": "http://169.254.169.254/latest/"}

    with pytest.raises(ValidationError, match="does not lead to a Pinterest video"):
        social_video_service.validate_url(PINTEREST, "https://pin.it/abc")


def test_a_pin_it_link_with_no_redirect_is_refused(fake_redirect):
    fake_redirect.locations = {}

    with pytest.raises(ValidationError):
        social_video_service.validate_url(PINTEREST, "https://pin.it/abc")


# --- yt-dlp is limited to the platform's own extractor ---


@pytest.mark.parametrize("platform", [PINTEREST, INSTAGRAM])
def test_only_the_platform_extractor_is_allowed(platform, fake_ydl):
    url = {"pinterest": "https://www.pinterest.com/pin/1/", "instagram": "https://www.instagram.com/reel/a/"}
    social_video_service.probe(platform, url[platform.key])

    assert fake_ydl.last_options["allowed_extractors"] == [platform.extractor]
    assert fake_ydl.last_options["ignoreconfig"] is True


def test_the_extractor_names_exist_in_yt_dlp():
    """A typo here would silently refuse every link, so check the real names."""
    from yt_dlp.extractor import gen_extractor_classes

    names = {extractor.IE_NAME.lower() for extractor in gen_extractor_classes()}

    assert PINTEREST.extractor in names
    assert INSTAGRAM.extractor in names


# --- Probe ---


def test_probe_reports_the_post_and_its_best_height(fake_ydl):
    info = social_video_service.probe(INSTAGRAM, "https://www.instagram.com/reel/a/")

    assert info.title == "A Test Reel"
    assert info.uploader == "someone"
    assert info.duration == 15
    assert info.height == 1280


def test_a_post_without_video_is_refused(fake_ydl):
    fake_ydl.info = {"title": "Just a picture", "formats": []}

    with pytest.raises(ValidationError, match="has no video"):
        social_video_service.probe(PINTEREST, "https://www.pinterest.com/pin/1/")


@pytest.mark.parametrize(
    "message, expected",
    [
        ("No suitable extractor found for URL", "not an Instagram Reel"),
        ("Requested content is not available, rate-limit reached or login required", "asked for a login"),
        ("This video is private", "is private"),
    ],
)
def test_yt_dlp_failures_become_readable(fake_ydl, message, expected):
    fake_ydl.raised = Exception(message)

    with pytest.raises(ValidationError, match=expected):
        social_video_service.probe(INSTAGRAM, "https://www.instagram.com/reel/a/")


def test_titles_fall_back_per_platform():
    assert social_video_service.safe_title(INSTAGRAM, "") == "instagram-reel"
    assert social_video_service.safe_title(PINTEREST, "../My Pin!") == "My_Pin"


# --- Processor ---


def _writes_a_file(options):
    Path(options["outtmpl"].replace("%(ext)s", "mp4")).write_bytes(b"video")


def test_a_download_reuses_the_details_from_the_preview(tmp_path, fake_ydl):
    fake_ydl.on_download = _writes_a_file

    social_video_service.probe(INSTAGRAM, REEL)
    social_video_service.download(INSTAGRAM, REEL, tmp_path)

    assert fake_ydl.lookups == 1


def test_old_details_are_read_again(fake_ydl, monkeypatch):
    social_video_service.probe(INSTAGRAM, REEL)
    monkeypatch.setattr(social_video_service, "METADATA_KEPT_SECONDS", 0)
    social_video_service.probe(INSTAGRAM, REEL)

    assert fake_ydl.lookups == 2


def test_only_the_oldest_details_make_room(fake_ydl, monkeypatch):
    monkeypatch.setattr(social_video_service, "MAX_KEPT_METADATA", 3)
    for number in range(5):
        social_video_service.probe(INSTAGRAM, f"https://www.instagram.com/reel/{number}/")
    assert len(social_video_service._kept_metadata) == 3

    fake_ydl.lookups = 0
    for number in (2, 3, 4):
        social_video_service.probe(INSTAGRAM, f"https://www.instagram.com/reel/{number}/")
    assert fake_ydl.lookups == 0


@pytest.mark.parametrize("shared", ["?igsh=abc", "?igsh=xyz&utm_source=ig", ""])
def test_everyone_who_shares_a_reel_gets_the_same_lookup(fake_ydl, shared):
    social_video_service.probe(INSTAGRAM, f"{REEL}?igsh=first")
    social_video_service.probe(INSTAGRAM, f"{REEL.rstrip('/')}{shared}")
    assert fake_ydl.lookups == 1

    social_video_service.probe(INSTAGRAM, "https://www.instagram.com/reel/other/")
    assert fake_ydl.lookups == 2


def test_a_post_is_looked_up_once_for_its_preview_and_its_download(client, fake_ydl, tmp_path, monkeypatch):
    fake_ydl.info = {"id": "abc", "title": "Beach day", "formats": [], "thumbnails": [{"url": f"{CDN}/a.jpg"}]}
    monkeypatch.setattr(
        social_video_service, "_fetch_image", lambda url, output_path: _jpeg(output_path)
    )

    client.post("/api/v1/tools/instagram-post-info", json={"url": "https://www.instagram.com/p/abc/?igsh=1"})
    body = client.post(
        "/api/v1/tools/instagram-post-download", json={"url": "https://www.instagram.com/p/abc/"}
    ).json()

    assert body["filename"] == "Beach_day.jpg"
    assert fake_ydl.lookups == 1


@pytest.mark.parametrize("missing", [None, {"id": "b", "formats": []}])
def test_a_post_with_an_empty_slide_is_not_kept(fake_ydl, missing):
    link = "https://www.instagram.com/p/abc/"
    photo = {"id": "a", "formats": [], "thumbnails": [{"url": f"{CDN}/a.jpg"}]}
    fake_ydl.info = {"_type": "playlist", "id": "abc", "title": "Beach day", "entries": [photo, missing]}
    assert len(social_video_service.probe_post(link).items) == 1

    fake_ydl.info = fake_ydl.info | {"entries": [photo, photo]}
    assert len(social_video_service.probe_post(link).items) == 2


@pytest.mark.parametrize(
    "save, link",
    [
        (lambda link, folder: social_video_service.download_post(link, folder), "https://www.instagram.com/p/abc/"),
        (
            lambda link, folder: social_video_service.download_image(PINTEREST, link, folder / "a.jpg"),
            "https://www.pinterest.com/pin/1/",
        ),
    ],
)
def test_a_photo_that_fails_is_looked_up_again_next_time(fake_ydl, monkeypatch, tmp_path, save, link):
    def refuse(url, output_path, platform=INSTAGRAM):
        raise ValidationError("A photo in that post could not be fetched.")

    fake_ydl.info = {"id": "a", "title": "Beach day", "formats": [], "thumbnails": [{"url": f"{CDN}/a.jpg"}]}
    monkeypatch.setattr(social_video_service, "_fetch_image", refuse)
    for _ in range(2):
        with pytest.raises(ValidationError):
            save(link, tmp_path)

    assert fake_ydl.lookups == 2


def test_one_failed_download_does_not_cost_the_others_their_details(tmp_path, fake_ydl):
    other = "https://www.instagram.com/reel/other/"
    social_video_service.probe(INSTAGRAM, REEL)
    social_video_service.probe(INSTAGRAM, other)
    fake_ydl.raised = Exception("HTTP Error 403: Forbidden")
    with pytest.raises(ValidationError):
        social_video_service.download(INSTAGRAM, REEL, tmp_path)

    social_video_service.probe(INSTAGRAM, other)
    assert fake_ydl.lookups == 2


def test_a_failed_download_reads_the_details_again_next_time(tmp_path, fake_ydl):
    social_video_service.probe(INSTAGRAM, REEL)
    fake_ydl.raised = Exception("HTTP Error 403: Forbidden")
    with pytest.raises(ValidationError):
        social_video_service.download(INSTAGRAM, REEL, tmp_path)

    fake_ydl.raised = None
    fake_ydl.on_download = _writes_a_file
    social_video_service.download(INSTAGRAM, REEL, tmp_path)

    assert fake_ydl.lookups == 2


def _rendition(name, width, height, kbps):
    return {
        "format_id": name, "url": f"https://cdn.test/{name}", "ext": "mp4", "protocol": "https",
        "width": width, "height": height, "vcodec": "vp9", "acodec": "none", "vbr": kbps, "tbr": kbps,
    }


@pytest.mark.parametrize(
    "platform, renditions, expected",
    [
        (INSTAGRAM, [(720, 1280, 755), (720, 1280, 2061), (720, 1280, 2916), (1080, 1920, 5819)], "2061"),
        (INSTAGRAM, [(720, 1280, 510), (720, 1280, 1036), (720, 1280, 1966), (720, 1280, 3140)], "1966"),
        (INSTAGRAM, [(322, 572, 447), (504, 896, 953), (720, 1280, 1795)], "1795"),
        (INSTAGRAM, [(1080, 1920, 5819)], "5819"),
        (PINTEREST, [(720, 1280, 755), (1080, 1920, 4486), (1080, 1920, 5819)], "5819"),
    ],
)
def test_a_reel_takes_the_rendition_nearest_the_target(
    tmp_path, monkeypatch, platform, renditions, expected
):
    """Runs yt-dlp's real choice, with only the lookup and the transfer replaced."""
    import yt_dlp

    chosen = []

    class ChoosingYDL(yt_dlp.YoutubeDL):
        def extract_info(self, url, download):
            formats = [_rendition(str(kbps), width, height, kbps) for width, height, kbps in renditions]
            unmeasured = {"format_id": "whole", "url": "https://cdn.test/whole", "ext": "mp4", "protocol": "https"}
            sound = _rendition("sound", None, None, 0) | {"vcodec": "none", "acodec": "mp4a.40.5", "abr": 81, "tbr": 81}
            return {
                "id": "a", "title": "A", "extractor": "Instagram", "extractor_key": "Instagram",
                "webpage_url": url, "formats": [sound, unmeasured, *formats],
            }

        def process_info(self, info):
            chosen.append(info["format_id"])
            (tmp_path / "download.mp4").write_bytes(b"video")

    monkeypatch.setattr(yt_dlp, "YoutubeDL", ChoosingYDL)

    link = {"pinterest": "https://www.pinterest.com/pin/1/", "instagram": REEL}[platform.key]
    social_video_service.download(platform, link, tmp_path)

    assert chosen == [f"{expected}+sound"]


def test_previews_are_scaled_down(monkeypatch):
    buffer = io.BytesIO()
    Image.effect_noise((1080, 1920), 60).save(buffer, "PNG")
    monkeypatch.setattr(
        social_video_service, "_open_checked", lambda request, timeout: FakeImageResponse(buffer.getvalue())
    )

    preview = social_video_service._fetch_thumbnail(f"{CDN}/cover.png")

    header, payload = preview.split(",")
    assert header == "data:image/jpeg;base64"
    with Image.open(io.BytesIO(base64.b64decode(payload))) as image:
        assert image.size == (270, 480)


def test_a_preview_that_is_not_an_image_is_left_out(monkeypatch):
    monkeypatch.setattr(
        social_video_service, "_open_checked", lambda request, timeout: FakeImageResponse(b"<html>login</html>")
    )

    assert social_video_service._fetch_thumbnail(f"{CDN}/cover.jpg") is None


def test_a_downloaded_video_is_verified_and_described(tmp_path, make_video, monkeypatch):
    output = tmp_path / "out.mp4"
    source = make_video("source.mp4", seconds=1.0, size="360x640")
    monkeypatch.setattr(social_video_service, "download", _fake_download_from(source))

    result = social_video_download_processor.process(
        output, platform="instagram", url="https://www.instagram.com/reel/a/"
    )

    assert result.output_path.is_file()
    assert result.details["Source"] == "Instagram"
    assert result.details["Resolution"] == "360x640"


def test_a_file_that_is_not_a_video_is_deleted(tmp_path, monkeypatch):
    output = tmp_path / "out.mp4"
    junk = tmp_path / "junk.mp4"
    junk.write_bytes(b"not a video at all")
    monkeypatch.setattr(social_video_service, "download", _fake_download_from(junk))

    with pytest.raises(ValidationError, match="did not return a playable video"):
        social_video_download_processor.process(
            output, platform="pinterest", url="https://www.pinterest.com/pin/1/"
        )

    assert not output.exists()


# --- API ---


@pytest.mark.parametrize(
    "path, url",
    [
        ("pinterest-info", "https://www.pinterest.com/pin/1/"),
        ("instagram-reels-info", "https://www.instagram.com/reel/a/"),
    ],
)
def test_info_endpoints_return_the_preview(client, fake_ydl, path, url):
    body = client.post(f"/api/v1/tools/{path}", json={"url": url}).json()

    assert body["title"] == "A Test Reel"
    assert body["height"] == 1280


def test_info_endpoint_refuses_another_host(client, fake_ydl):
    response = client.post(
        "/api/v1/tools/instagram-reels-info", json={"url": "https://evil.test/reel/a"}
    )

    assert response.status_code == 400
    assert "Only Instagram links" in response.json()["detail"]


@pytest.mark.parametrize(
    "path, url",
    [
        ("pinterest-download", "https://www.pinterest.com/pin/1/"),
        ("instagram-reels-download", "https://www.instagram.com/reel/a/"),
    ],
)
def test_download_endpoints_name_the_file_after_the_post(
    client, fake_ydl, make_video, monkeypatch, path, url
):
    source = make_video("source.mp4", seconds=1.0, size="360x640")
    monkeypatch.setattr(social_video_service, "download", _fake_download_from(source))

    body = client.post(f"/api/v1/tools/{path}", json={"url": url}).json()

    assert body["filename"] == "A_Test_Reel.mp4"
    assert body["details"]["Resolution"] == "360x640"


@pytest.mark.parametrize(
    "path, url",
    [
        ("pinterest", "https://www.pinterest.com/pin/1/"),
        ("instagram-reels", "https://www.instagram.com/reel/a/"),
        ("instagram-post", "https://www.instagram.com/p/a/"),
    ],
)
def test_only_the_preview_asks_for_the_picture_and_the_size(client, fake_ydl, monkeypatch, path, url):
    host = "https://v1.pinimg.com" if path == "pinterest" else CDN
    fake_ydl.info |= {
        "thumbnail": "https://elsewhere.test/cover.jpg",
        "formats": [{"format_id": "1", "url": f"{host}/1.mp4", "protocol": "https", "height": 9}],
    }
    asked = []
    monkeypatch.setattr(social_video_service, "_peek", lambda url: asked.append("size") or (1000, 38))
    monkeypatch.setattr(
        social_video_service, "_fetch_thumbnail", lambda url: asked.append("picture") if url else None
    )

    client.post(f"/api/v1/tools/{path}-info", json={"url": url})
    assert "size" in asked

    asked.clear()
    client.post(f"/api/v1/tools/{path}-download", json={"url": url})
    assert asked == []


def _served(name, **overrides):
    """A format as yt-dlp lists it for Instagram's servers."""
    return {"format_id": name, "url": f"{CDN}/{name}.mp4", "protocol": "https"} | overrides


def test_a_reel_is_offered_straight_from_instagram(client, fake_ydl):
    fake_ydl.info |= {
        "thumbnail": f"{CDN}/cover.jpg",
        "formats": [
            _served("dash-sound", vcodec="none"),
            _served("1"),
            _served("2"),
            _served("dash-picture", height=1920, width=1080, vcodec="vp9", acodec="none"),
        ],
    }

    body = client.post("/api/v1/tools/instagram-reels-info", json={"url": REEL}).json()

    assert body["direct_urls"] == [f"{CDN}/2.mp4"]
    assert body["thumbnail"] == f"{CDN}/cover.jpg"
    assert body["filename"] == "A_Test_Reel.mp4"
    assert body["size_bytes"] == 1000
    assert body["duration"] == 15


@pytest.mark.parametrize(
    "served",
    [
        _served("dash-only", vcodec="vp9", acodec="none", height=1280),
        _served("1", url="http://scontent.cdninstagram.com/a.mp4", height=1280),
        _served("1", url="https://cdninstagram.com.evil.test/a.mp4", height=1280),
        _served("1", url="https://evil.test/a.mp4", height=1280),
    ],
)
def test_only_finished_files_on_instagram_servers_are_offered(fake_ydl, served):
    fake_ydl.info |= {"formats": [served]}

    info = social_video_service.probe(INSTAGRAM, REEL)

    assert info.direct_urls == []
    assert info.size_bytes is None


def test_a_pin_video_has_a_size_but_goes_through_the_server(client, fake_ydl):
    video = {"url": "https://v1.pinimg.com/a.mp4", "protocol": "https", "height": 1920, "width": 1080}
    playlist = {"url": "https://v1.pinimg.com/a.m3u8", "protocol": "m3u8_native", "height": 1280, "width": 720}
    fake_ydl.info |= {"formats": [video, playlist]}

    body = client.post(
        "/api/v1/tools/pinterest-info", json={"url": "https://www.pinterest.com/pin/1/"}
    ).json()

    assert body["direct_urls"] == []
    assert body["size_bytes"] == 1000


@pytest.fixture
def relay(monkeypatch):
    monkeypatch.setattr(settings, "pinterest_relay_url", "https://relay.test/")
    monkeypatch.setattr(settings, "pinterest_relay_secret", SecretStr("a-test-secret"))
    monkeypatch.setattr(social_video_service.time, "time", lambda: 1_800_000_000.5)


def _pin_info(client, fake_ydl, video_url):
    fake_ydl.info |= {"formats": [{"url": video_url, "protocol": "https", "height": 1920, "width": 1080}]}
    return client.post(
        "/api/v1/tools/pinterest-info", json={"url": "https://www.pinterest.com/pin/1/"}
    ).json()


def test_a_pin_video_is_offered_through_the_relay(client, fake_ydl, relay):
    body = _pin_info(client, fake_ydl, "https://v1.pinimg.com/videos/a.mp4")

    link = urlparse(body["direct_urls"][0])
    assert (link.scheme, link.netloc, link.path) == ("https", "relay.test", "/videos/a.mp4")
    expected = hmac.new(b"a-test-secret", b"/videos/a.mp4:1800003600", "sha256").hexdigest()
    assert parse_qs(link.query) == {"expires": ["1800003600"], "signature": [expected]}
    assert "a-test-secret" not in str(body)


@pytest.mark.parametrize("missing", ["pinterest_relay_url", "pinterest_relay_secret"])
def test_without_a_complete_relay_a_pin_goes_through_the_server(client, fake_ydl, relay, monkeypatch, missing):
    monkeypatch.setattr(settings, missing, None)

    assert _pin_info(client, fake_ydl, "https://v1.pinimg.com/videos/a.mp4")["direct_urls"] == []


def test_only_pinterests_video_server_goes_through_the_relay(client, fake_ydl, relay):
    assert _pin_info(client, fake_ydl, "https://v9.pinimg.com/videos/a.mp4")["direct_urls"] == []


@pytest.mark.parametrize("playlist_height, is_relayed", [(1280, True), (1920, True), (2160, False)])
def test_the_relay_never_costs_a_pin_its_sharpest_version(client, fake_ydl, relay, playlist_height, is_relayed):
    fake_ydl.info |= {
        "formats": [
            {"url": "https://v1.pinimg.com/a.m3u8", "protocol": "m3u8_native", "height": playlist_height},
            {"url": "https://v1.pinimg.com/a.mp4", "protocol": "https", "height": 1920},
        ]
    }

    body = client.post(
        "/api/v1/tools/pinterest-info", json={"url": "https://www.pinterest.com/pin/1/"}
    ).json()

    assert bool(body["direct_urls"]) is is_relayed
    assert body["height"] == max(playlist_height, 1920)


def test_a_reel_does_not_use_the_relay(client, fake_ydl, relay):
    fake_ydl.info |= {"formats": [_served("1", height=1280)]}

    body = client.post("/api/v1/tools/instagram-reels-info", json={"url": REEL}).json()

    assert body["direct_urls"] == [f"{CDN}/1.mp4"]


def test_sizes_add_up_or_are_unknown(monkeypatch):
    facts = {"a": (5, 9), "b": (7, 4), "unknown": (0, 0)}
    monkeypatch.setattr(social_video_service, "_peek", facts.get)

    assert social_video_service._size_and_length(["a"]) == (5, 9)
    assert social_video_service._size_and_length(["a", "b"]) == (12, 0)
    assert social_video_service._size_and_length(["a", "unknown"]) == (None, 0)
    assert social_video_service._size_and_length([]) == (None, 0)


def _movie_header(version, timescale, length):
    dates, layout = (b"\0" * 16, ">IQ") if version else (b"\0" * 8, ">II")
    return b"ftyp....moov....mvhd" + bytes([version, 0, 0, 0]) + dates + struct.pack(layout, timescale, length)


@pytest.mark.parametrize(
    "start, seconds",
    [
        (_movie_header(0, 1000, 38288), 38),
        (_movie_header(1, 90000, 90000 * 75), 75),
        (_movie_header(0, 0, 500), 0),
        (_movie_header(0, 1000, 38288)[:-6], 0),
        (b"ftyp....moov....mvhd", 0),
        (b"\xff\xd8\xff a photo", 0),
        (b"", 0),
    ],
)
def test_a_video_length_is_read_from_its_first_bytes(start, seconds):
    assert social_video_service._video_seconds(start) == seconds


def test_a_real_video_gives_its_size_and_length(make_video, monkeypatch):
    content = make_video("source.mp4", seconds=2.0, size="360x640").read_bytes()

    class Served(io.BytesIO):
        headers = {"Content-Range": f"bytes 0-65535/{len(content)}"}

    monkeypatch.setattr(social_video_service, "_open_checked", lambda request, timeout: Served(content))
    # The test video keeps its index at the end.
    monkeypatch.setattr(social_video_service, "PEEK_BYTES", len(content))

    assert REAL_PEEK(f"{CDN}/a.mp4") == (len(content), 2)


def test_an_unreachable_file_has_no_size_or_length(monkeypatch):
    def refuse(request, timeout):
        raise OSError("refused")

    monkeypatch.setattr(social_video_service, "_open_checked", refuse)

    assert REAL_PEEK(f"{CDN}/a.mp4") == (0, 0)


@pytest.fixture
def redirecting_server():
    """A local server that sends /start on to /elsewhere, and the paths it was asked for."""
    asked = []

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            asked.append(self.path)
            self.send_response(302 if self.path == "/start" else 200)
            self.send_header("Location", "/elsewhere")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def log_message(self, *_details):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}", asked
    server.shutdown()
    server.server_close()


def test_a_size_check_does_not_follow_a_redirect(redirecting_server):
    address, asked = redirecting_server

    assert REAL_PEEK(f"{address}/start") == (0, 0)
    assert asked == ["/start"]


def test_a_photo_download_does_not_follow_a_redirect(redirecting_server, monkeypatch, tmp_path):
    address, asked = redirecting_server
    monkeypatch.setattr(social_video_service, "_on_hosts", lambda url, suffixes: True)

    with pytest.raises(ValidationError, match="could not be fetched"):
        social_video_service._fetch_image(f"{address}/start", tmp_path / "out.jpg")

    assert asked == ["/start"]
    assert not (tmp_path / "out.jpg").exists()


def test_a_pin_it_link_that_loops_is_refused(fake_redirect):
    fake_redirect.locations = {"pin.it/abc": "https://pin.it/abc"}

    with pytest.raises(ValidationError, match="does not lead to a Pinterest video"):
        social_video_service.validate_url(PINTEREST, "https://pin.it/abc")


# --- Instagram posts: photos, videos and carousels ---


def _carousel():
    return {
        "_type": "playlist",
        "title": "Post by someone",
        "description": "Beach day",
        "channel": "someone",
        "entries": [
            {
                "id": "a",
                "formats": [{"url": "https://video.test/a.mp4", "width": 720, "height": 1280}],
                "thumbnails": [{"url": f"{CDN}/a.jpg", "width": 720, "height": 1280}],
            },
            {
                "id": "b",
                "formats": [],
                "thumbnails": [
                    {"url": f"{CDN}/b-small.jpg", "width": 320, "height": 320},
                    {"url": f"{CDN}/b.jpg", "width": 1080, "height": 1080},
                ],
            },
        ],
    }


def _jpeg(path: Path) -> Path:
    Image.new("RGB", (40, 40), (200, 80, 80)).save(path, "JPEG")
    return path


def test_probe_post_lists_photos_and_videos(fake_ydl):
    fake_ydl.info = _carousel()

    info = social_video_service.probe_post("https://www.instagram.com/p/abc/")

    assert [item.kind for item in info.items] == ["video", "image"]
    assert (info.items[1].width, info.items[1].height) == (1080, 1080)
    assert info.uploader == "someone"
    assert fake_ydl.last_options["ignore_no_formats_error"] is True
    assert fake_ydl.last_options["allowed_extractors"] == ["instagram"]


def test_a_single_photo_post_is_one_image(fake_ydl):
    fake_ydl.info = {"title": "Photo", "formats": [], "thumbnails": [{"url": f"{CDN}/p.jpg", "width": 1080, "height": 1350}]}

    info = social_video_service.probe_post("https://www.instagram.com/p/abc/")

    assert [item.kind for item in info.items] == ["image"]


def test_a_post_with_nothing_to_save_is_refused(fake_ydl):
    fake_ydl.info = {"title": "Empty", "formats": [], "thumbnails": []}

    with pytest.raises(ValidationError, match="no photos or videos"):
        social_video_service.probe_post("https://www.instagram.com/p/abc/")


@pytest.mark.parametrize(
    "url",
    [
        "https://evil.test/photo.jpg",
        "https://cdninstagram.com.evil.test/photo.jpg",
        "http://scontent.cdninstagram.com/photo.jpg",
        "http://169.254.169.254/latest/",
    ],
)
def test_photos_are_only_fetched_from_instagram_cdn(tmp_path, url):
    with pytest.raises(ValidationError, match="unexpected host"):
        social_video_service._fetch_image(url, tmp_path / "out.jpg")


def test_download_post_saves_slides_in_order(tmp_path, fake_ydl, make_video, monkeypatch):
    fake_ydl.info = _carousel()
    clip = make_video("clip.mp4", seconds=1.0, size="320x240")
    fake_ydl.on_download = lambda options: shutil.copy(clip, tmp_path / "item-1.mp4")
    fetched = []

    def fake_fetch(url, output_path):
        fetched.append(url)
        return _jpeg(output_path)

    monkeypatch.setattr(social_video_service, "_fetch_image", fake_fetch)

    saved = social_video_service.download_post("https://www.instagram.com/p/abc/", tmp_path)

    assert [path.name for path in saved] == ["01.mp4", "02.jpg"]
    assert fetched == [f"{CDN}/b.jpg"]
    assert fake_ydl.last_options["match_filter"] is social_video_service._skip_photo_slides


def test_a_photo_only_post_never_runs_a_yt_dlp_download(tmp_path, fake_ydl, monkeypatch):
    """yt-dlp forces 'No video formats' while downloading, so photos must skip it."""
    fake_ydl.info = {"title": "Photo", "formats": [], "thumbnails": [{"url": f"{CDN}/p.jpg"}]}
    fake_ydl.on_download = lambda options: pytest.fail("a photo post must not be downloaded through yt-dlp")
    monkeypatch.setattr(social_video_service, "_fetch_image", lambda url, output_path: _jpeg(output_path))

    saved = social_video_service.download_post("https://www.instagram.com/p/abc/", tmp_path)

    assert [path.name for path in saved] == ["01.jpg"]


def test_the_match_filter_skips_only_photo_slides():
    assert social_video_service._skip_photo_slides({"formats": []}, incomplete=True)
    assert social_video_service._skip_photo_slides({"formats": [{"url": "x"}]}, incomplete=True) is None
    assert social_video_service._skip_photo_slides({"title": "playlist"}, incomplete=False) is None


def test_a_carousel_comes_back_as_a_zip(tmp_path, make_video, monkeypatch):
    import zipfile

    output = tmp_path / "result" / "post.zip"
    output.parent.mkdir()
    clip = make_video("clip.mp4", seconds=1.0, size="320x240")

    def fake_download_post(url, target_dir):
        video = Path(target_dir) / "01.mp4"
        shutil.copy(clip, video)
        return [video, _jpeg(Path(target_dir) / "02.jpg")]

    monkeypatch.setattr(social_video_service, "download_post", fake_download_post)

    result = instagram_post_download_processor.process(output, url="https://www.instagram.com/p/abc/")

    assert result.file_count == 2
    assert result.details["Items"] == "1 photo, 1 video"
    with zipfile.ZipFile(output) as archive:
        assert sorted(archive.namelist()) == ["01.mp4", "02.jpg"]
    assert not (output.parent / "parts").exists()


def test_a_single_photo_comes_back_as_a_jpeg(tmp_path, monkeypatch):
    output = tmp_path / "result" / "post.jpg"
    output.parent.mkdir()
    monkeypatch.setattr(
        social_video_service,
        "download_post",
        lambda url, target_dir: [_jpeg(Path(target_dir) / "01.jpg")],
    )

    result = instagram_post_download_processor.process(output, url="https://www.instagram.com/p/abc/")

    assert result.output_path.is_file()
    assert result.details["Items"] == "1 photo"


def test_post_info_endpoint_lists_items(client, fake_ydl):
    fake_ydl.info = _carousel()

    body = client.post("/api/v1/tools/instagram-post-info", json={"url": "https://www.instagram.com/p/abc/"}).json()

    assert [item["kind"] for item in body["items"]] == ["video", "image"]
    assert body["filename"] == "Beach_day.zip"
    # The video is not on Instagram's servers, so the whole post goes through this one.
    assert body["direct_urls"] == []


def test_a_post_is_offered_straight_from_instagram(fake_ydl):
    fake_ydl.info = _carousel()
    fake_ydl.info["entries"][0]["formats"] = [_served("1", width=720, height=1280)]

    info = social_video_service.probe_post("https://www.instagram.com/p/abc/")

    assert info.direct_urls == [f"{CDN}/1.mp4", f"{CDN}/b.jpg"]
    assert info.size_bytes == 2000


@pytest.mark.parametrize(
    "name, is_direct",
    [
        ("b.jpg?stp=dst-jpg_e35", True),
        ("b.jpg?stp=dst-webp_e35", False),
        ("b.webp", False),
    ],
)
def test_a_photo_that_needs_converting_goes_through_the_server(fake_ydl, name, is_direct):
    fake_ydl.info = _carousel()
    photo = f"{CDN}/{name}"
    fake_ydl.info["entries"] = [
        {"id": "b", "formats": [], "thumbnails": [{"url": photo, "width": 9, "height": 9}]}
    ]

    info = social_video_service.probe_post("https://www.instagram.com/p/abc/")

    assert info.direct_urls == ([photo] if is_direct else [])


def test_post_download_endpoint_zips_a_carousel(client, fake_ydl, make_video, monkeypatch):
    fake_ydl.info = _carousel()
    clip = make_video("clip.mp4", seconds=1.0, size="320x240")

    def fake_download_post(url, target_dir):
        video = Path(target_dir) / "01.mp4"
        shutil.copy(clip, video)
        return [video, _jpeg(Path(target_dir) / "02.jpg")]

    monkeypatch.setattr(social_video_service, "download_post", fake_download_post)

    body = client.post("/api/v1/tools/instagram-post-download", json={"url": "https://www.instagram.com/p/abc/"}).json()

    assert body["filename"] == "Beach_day.zip"
    assert body["details"]["Items"] == "1 photo, 1 video"


def test_without_sizes_the_last_photo_candidate_wins():
    """yt-dlp sorts candidates best-last; Instagram sometimes omits sizes."""
    entry = {"thumbnails": [{"url": f"{CDN}/small.jpg"}, {"url": f"{CDN}/best.jpg"}]}

    assert social_video_service._largest_image(entry)["url"] == f"{CDN}/best.jpg"


# --- Pinterest photo pins ---

PINIMG = "https://i.pinimg.com"


def _photo_pin():
    """What yt-dlp returns for a pin with no video: no formats, the photo sizes as thumbnails."""
    return {
        "id": "1",
        "title": "Mountain at dawn",
        "uploader": "someone",
        "formats": [],
        "thumbnails": [
            {"url": f"{PINIMG}/236x/a.jpg", "width": 236, "height": 354},
            {"url": f"{PINIMG}/originals/a.jpg", "width": 1749, "height": 2624},
            {"url": f"{PINIMG}/736x/a.jpg", "width": 736, "height": 1104},
        ],
    }


class FakeImageResponse:
    """Stands in for urlopen's response, serving one image payload."""

    def __init__(self, payload: bytes):
        self.payload = payload

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def read(self, limit=-1):
        return self.payload


def test_a_photo_pin_is_offered_as_its_largest_image(fake_ydl):
    fake_ydl.info = _photo_pin()

    info = social_video_service.probe(PINTEREST, "https://www.pinterest.com/pin/1/")

    assert info.kind == "image"
    assert (info.width, info.height) == (1749, 2624)
    assert info.title == "Mountain at dawn"
    assert fake_ydl.last_options["ignore_no_formats_error"] is True


def test_an_instagram_reel_without_video_is_still_refused(fake_ydl):
    fake_ydl.info = {"title": "Photo", "formats": [], "thumbnails": [{"url": f"{CDN}/p.jpg"}]}

    with pytest.raises(ValidationError, match="has no video"):
        social_video_service.probe(INSTAGRAM, "https://www.instagram.com/reel/a/")
    assert "ignore_no_formats_error" not in fake_ydl.last_options


def test_download_image_fetches_the_original(tmp_path, fake_ydl, monkeypatch):
    fake_ydl.info = _photo_pin()
    fetched = []

    def fake_fetch(url, output_path, platform):
        fetched.append((url, platform))
        return _jpeg(output_path)

    monkeypatch.setattr(social_video_service, "_fetch_image", fake_fetch)

    saved = social_video_service.download_image(
        PINTEREST, "https://www.pinterest.com/pin/1/", tmp_path / "pin.jpg"
    )

    assert saved.is_file()
    assert fetched == [(f"{PINIMG}/originals/a.jpg", PINTEREST)]


@pytest.mark.parametrize(
    "url",
    [
        "https://evil.test/a.jpg",
        "https://pinimg.com.evil.test/a.jpg",
        "http://i.pinimg.com/originals/a.jpg",
        "https://scontent.cdninstagram.com/a.jpg",
    ],
)
def test_pin_photos_are_only_fetched_from_pinimg(tmp_path, url):
    with pytest.raises(ValidationError, match="Pinterest pointed a photo at an unexpected host"):
        social_video_service._fetch_image(url, tmp_path / "out.jpg", PINTEREST)


def test_a_transparent_png_is_saved_on_white(tmp_path, monkeypatch):
    buffer = io.BytesIO()
    Image.new("RGBA", (8, 8), (0, 0, 0, 0)).save(buffer, "PNG")
    monkeypatch.setattr(
        social_video_service, "_open_checked", lambda request, timeout: FakeImageResponse(buffer.getvalue())
    )

    saved = social_video_service._fetch_image(
        f"{PINIMG}/originals/a.png", tmp_path / "out.jpg", PINTEREST
    )

    with Image.open(saved) as image:
        assert image.format == "JPEG"
        assert all(channel > 245 for channel in image.getpixel((4, 4)))


def test_a_photo_pin_comes_back_as_a_described_jpeg(tmp_path, monkeypatch):
    output = tmp_path / "pin.jpg"
    monkeypatch.setattr(
        social_video_service, "download_image", lambda platform, url, output_path: _jpeg(output_path)
    )

    result = social_video_download_processor.process(
        output, platform="pinterest", url="https://www.pinterest.com/pin/1/"
    )

    assert result.output_path.is_file()
    assert result.details["Source"] == "Pinterest"
    assert result.details["Resolution"] == "40x40"


def test_pinterest_endpoints_handle_a_photo_pin(client, fake_ydl, monkeypatch):
    fake_ydl.info = _photo_pin()
    monkeypatch.setattr(
        social_video_service, "_fetch_image", lambda url, output_path, platform: _jpeg(output_path)
    )

    info = client.post("/api/v1/tools/pinterest-info", json={"url": "https://www.pinterest.com/pin/1/"}).json()
    body = client.post("/api/v1/tools/pinterest-download", json={"url": "https://www.pinterest.com/pin/1/"}).json()

    assert (info["kind"], info["width"], info["height"]) == ("image", 1749, 2624)
    assert body["filename"] == "Mountain_at_dawn.jpg"
    assert body["details"]["Resolution"] == "40x40"
