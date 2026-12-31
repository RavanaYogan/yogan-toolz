"""YouTube download and YouTube to MP3 tests.

Hermetic: yt-dlp is replaced with a fake, so nothing here touches the network.
"""

import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.processors.youtube_download import youtube_download_processor, youtube_mp3_processor
from app.services import social_video_service, youtube_service
from app.services.validation_service import ValidationError

VIDEO = "https://www.youtube.com/watch?v=abcdefghijk"


def _video(format_id, width, height, note, vcodec="avc1.64002a", *, fps=30, hdr=False, size=1000, protocol="https"):
    return {
        "format_id": format_id,
        "width": width,
        "height": height,
        "format_note": note,
        "vcodec": vcodec,
        "acodec": "none",
        "fps": fps,
        "dynamic_range": "HDR10" if hdr else "SDR",
        "filesize": size,
        "protocol": protocol,
        "ext": "mp4" if vcodec.startswith(("avc1", "av01")) else "webm",
        "url": f"https://rr1.googlevideo.com/videoplayback?itag={format_id}",
    }


def _audio(format_id, ext, abr, *, note="medium", size=100):
    return {
        "format_id": format_id,
        "format_note": note,
        "vcodec": "none",
        "acodec": "mp4a.40.2" if ext == "m4a" else "opus",
        "ext": ext,
        "abr": abr,
        "filesize": size,
        "protocol": "https",
        "language_preference": -1,
        "url": f"https://rr1.googlevideo.com/videoplayback?itag={format_id}",
    }


FORMATS = [
    _audio("140-drc", "m4a", 129, note="medium, DRC"),
    _audio("140", "m4a", 129),
    _audio("251", "webm", 132),
    _video("134", 640, 360, "360p", size=10),
    _video("18", 640, 360, "360p", size=12) | {"acodec": "mp4a.40.2"},
    _video("136", 1280, 720, "720p", size=50),
    _video("298", 1280, 720, "720p60", fps=60, size=90),
    _video("302", 1280, 720, "720p60", "vp9", fps=60, size=60),
    _video("299", 1920, 1080, "1080p60", fps=60, size=170),
    _video("303", 1920, 1080, "1080p60", "vp9", fps=60, size=120),
    _video("699", 1920, 1080, "1080p60 HDR", "av01.0.09M", fps=60, hdr=True, size=200),
    _video("617", 1920, 1080, None, "vp09.00.41", fps=60, protocol="m3u8_native"),
    _video("401", 3840, 2160, "2160p60", "av01.0.13M", fps=60, size=800),
    _video("315", 3840, 2160, "2160p60", "vp9", fps=60, size=940),
    _video("337", 3840, 2160, "2160p60 HDR", "vp9.2", fps=60, hdr=True, size=1100),
]


@pytest.fixture
def client(workspace):
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(autouse=True)
def nothing_kept(monkeypatch):
    social_video_service._kept_metadata.clear()
    monkeypatch.setattr(social_video_service, "_fetch_thumbnail", lambda url, suffixes=None: None)


class FakeYDL:
    """Stands in for yt_dlp.YoutubeDL and records what it was given."""

    info: dict = {}
    lookups = 0
    raised: Exception | None = None
    last_options: dict = {}
    #: The details a download was asked to process.
    processed: dict | None = None
    #: Called with the options on a download, to write files.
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
        type(self).lookups += 1
        type(self).looked_up = url
        return type(self).info

    def sanitize_info(self, info):
        return dict(info)

    def process_ie_result(self, info, download):
        if type(self).raised:
            raise type(self).raised
        type(self).processed = info
        type(self).on_download(type(self).last_options)


@pytest.fixture
def fake_ydl(monkeypatch):
    import yt_dlp

    FakeYDL.info = {
        "id": "abcdefghijk",
        "title": "A Test Video",
        "uploader": "someone",
        "duration": 95,
        "thumbnail": "https://i.ytimg.com/vi/abcdefghijk/maxresdefault.jpg",
        "live_status": "not_live",
        "formats": [dict(entry) for entry in FORMATS],
        # What reading the video already picked, as yt-dlp leaves it at the top.
        "format_id": "315+251",
        "requested_formats": [dict(FORMATS[-2]), dict(FORMATS[2])],
        "url": "https://rr1.googlevideo.com/videoplayback?itag=315",
    }
    FakeYDL.raised = None
    FakeYDL.lookups = 0
    FakeYDL.last_options = {}
    FakeYDL.processed = None
    FakeYDL.on_download = None
    monkeypatch.setattr(yt_dlp, "YoutubeDL", FakeYDL)
    return FakeYDL


def _writes(source: Path):
    """A download that copies `source` to where yt-dlp was told to write."""

    def write(options):
        target = Path(options["outtmpl"].replace("%(ext)s", source.suffix.lstrip(".")))
        shutil.copy(source, target)

    return write


# --- Links: these endpoints take a URL, so they must not fetch anything else ---


@pytest.mark.parametrize(
    "url",
    [
        "https://www.youtube.com/watch?v=abcdefghijk",
        "https://www.youtube.com/watch?v=abcdefghijk&list=PL123&index=4",
        "https://m.youtube.com/watch?v=abcdefghijk&t=30s",
        "https://music.youtube.com/watch?v=abcdefghijk",
        "https://youtu.be/abcdefghijk?si=share",
        "https://www.youtube.com/shorts/abcdefghijk",
        "https://www.youtube.com/live/abcdefghijk",
        "https://www.youtube-nocookie.com/embed/abcdefghijk",
        "youtube.com/watch?v=abcdefghijk",
    ],
)
def test_youtube_links_name_their_video(url):
    assert youtube_service.video_id(url) == "abcdefghijk"


@pytest.mark.parametrize(
    "url, message",
    [
        ("", "Paste a YouTube link"),
        ("https://youtube.com.evil.test/watch?v=abcdefghijk", "Only YouTube links"),
        ("https://evil.test/?u=youtube.com/watch?v=abcdefghijk", "Only YouTube links"),
        ("ftp://youtube.com/watch?v=abcdefghijk", "Only http and https"),
        ("https://www.youtube.com/playlist?list=PL123", "not one YouTube video"),
        ("https://www.youtube.com/@someone", "not one YouTube video"),
        ("https://www.youtube.com/watch?v=short", "not one YouTube video"),
    ],
)
def test_other_links_are_refused(url, message):
    with pytest.raises(ValidationError, match=message):
        youtube_service.video_id(url)


def test_yt_dlp_only_sees_a_plain_watch_link(fake_ydl):
    youtube_service.probe("https://youtu.be/abcdefghijk?list=PL123&si=share")

    assert fake_ydl.looked_up == VIDEO
    assert fake_ydl.last_options["allowed_extractors"] == ["youtube"]
    assert fake_ydl.last_options["noplaylist"] is True


def test_the_extractor_name_exists_in_yt_dlp():
    from yt_dlp.extractor import gen_extractor_classes

    assert "youtube" in {extractor.IE_NAME.lower() for extractor in gen_extractor_classes()}


def test_deno_is_installed_and_handed_to_yt_dlp(fake_ydl):
    runtime = youtube_service._deno()

    assert runtime and Path(runtime).is_file()
    youtube_service.probe(VIDEO)
    assert fake_ydl.last_options["js_runtimes"] == {"deno": {"path": runtime}}


# --- Picking the streams ---


def test_each_quality_takes_the_stream_that_plays_best(fake_ydl):
    info = youtube_service.probe(VIDEO)
    picked = {quality.label: quality.format_id for quality in info.qualities}

    # SDR before HDR; H.264 before VP9; m3u8 ignored; a picture-only stream before
    # the old combined one; the 60 fps version.
    assert picked == {"1080p": "299", "720p": "298", "360p": "134"}


def test_a_4k_video_is_offered_at_1080p_and_below(fake_ydl):
    assert any(entry.get("height") == 2160 for entry in fake_ydl.info["formats"])

    info = youtube_service.probe(VIDEO)

    assert [quality.height for quality in info.qualities] == [1080, 720, 360]


def test_vp9_is_taken_before_av1_when_there_is_no_h264(fake_ydl):
    fake_ydl.info["formats"] = [
        _video("399", 1920, 1080, "1080p", "av01.0.08M", size=90),
        _video("248", 1920, 1080, "1080p", "vp9", size=80),
        _audio("140", "m4a", 129),
    ]

    assert youtube_service.probe(VIDEO).qualities[0].format_id == "248"


def test_sizes_add_the_sound_and_audio_bitrate_is_reported(fake_ydl):
    info = youtube_service.probe(VIDEO)

    assert info.qualities[0].estimated_bytes == 170 + 100
    assert info.audio_kbps == 132
    assert (info.title, info.uploader, info.duration) == ("A Test Video", "someone", 95)


def test_a_tall_short_counts_by_youtubes_name_for_it(fake_ydl):
    fake_ydl.info["formats"] = [_video("137", 1080, 1920, "1080p"), _audio("140", "m4a", 129)]

    (quality,) = youtube_service.probe(VIDEO).qualities

    assert (quality.label, quality.width, quality.stream_height) == ("1080p", 1080, 1920)


def test_low_qualities_appear_only_when_nothing_better_exists(fake_ydl):
    fake_ydl.info["formats"] = [
        _video("133", 320, 240, "240p"),
        _video("160", 192, 144, "144p"),
        _audio("140", "m4a", 129),
    ]
    assert [q.label for q in youtube_service.probe(VIDEO).qualities] == ["240p", "144p"]

    social_video_service._kept_metadata.clear()
    fake_ydl.info["formats"].append(_video("134", 640, 360, "360p"))
    assert [q.label for q in youtube_service.probe(VIDEO).qualities] == ["360p"]


@pytest.mark.parametrize(
    "status, message",
    [("is_live", "live stream"), ("post_live", "live stream"), ("is_upcoming", "hasn't started")],
)
def test_live_and_upcoming_videos_are_refused(fake_ydl, status, message):
    fake_ydl.info["live_status"] = status

    with pytest.raises(ValidationError, match=message):
        youtube_service.probe(VIDEO)


@pytest.mark.parametrize(
    "error, expected",
    [
        ("Private video. Sign in if you've been granted access", "private"),
        ("Sign in to confirm your age", "age-restricted"),
        ("Sign in to confirm you're not a bot", "sign in"),
        ("Join this channel to get access to members-only content", "members only"),
        ("Video unavailable", "unavailable"),
        ("something else entirely", "could not be read"),
    ],
)
def test_youtube_failures_become_readable(fake_ydl, error, expected):
    fake_ydl.raised = Exception(error)

    with pytest.raises(ValidationError, match=expected):
        youtube_service.probe(VIDEO)


# --- Downloads ---


def test_a_video_download_joins_the_picked_picture_and_sound(tmp_path, fake_ydl, make_video):
    fake_ydl.on_download = _writes(make_video("source.mp4", seconds=1.0, size="320x240"))

    produced, quality = youtube_service.download_video(VIDEO, 1080, tmp_path)

    assert produced.name == "video.mp4"
    assert quality.label == "1080p"
    assert fake_ydl.last_options["format"] == "299+140"
    assert fake_ydl.last_options["merge_output_format"] == "mp4"


def test_a_quality_the_video_lacks_is_refused(tmp_path, fake_ydl):
    with pytest.raises(ValidationError, match="480p is not available"):
        youtube_service.download_video(VIDEO, 480, tmp_path)


@pytest.mark.parametrize("height", [4320, 2160, 1440])
def test_nothing_above_1080p_can_be_asked_for(tmp_path, client, fake_ydl, height):
    with pytest.raises(ValidationError, match="Quality must be one of: 1080p"):
        youtube_service.download_video(VIDEO, height, tmp_path)

    body = {"url": VIDEO, "height": height}
    assert client.post("/api/v1/tools/youtube-download", json=body).status_code == 422


def test_the_sound_alone_is_fetched_without_the_earlier_pick(tmp_path, fake_ydl, make_audio):
    """Reading a video leaves yt-dlp's own pick at the top; downloading one stream must not fetch it."""
    fake_ydl.on_download = _writes(make_audio("source.webm", seconds=1.0))

    produced, _video_info = youtube_service.download_audio(VIDEO, tmp_path)

    assert produced.name == "audio.webm"
    assert fake_ydl.last_options["format"] == "251"
    assert "requested_formats" not in fake_ydl.processed
    assert "url" not in fake_ydl.processed
    assert fake_ydl.processed["formats"] and fake_ydl.processed["title"] == "A Test Video"


def test_the_preview_and_the_download_share_one_lookup(tmp_path, fake_ydl, make_video):
    fake_ydl.on_download = _writes(make_video("source.mp4", seconds=1.0))

    youtube_service.probe(VIDEO)
    youtube_service.download_video("https://youtu.be/abcdefghijk", 360, tmp_path)

    assert fake_ydl.lookups == 1


def test_a_failed_download_reads_the_details_again_next_time(tmp_path, fake_ydl):
    youtube_service.probe(VIDEO)
    fake_ydl.raised = Exception("HTTP Error 403: Forbidden")

    with pytest.raises(ValidationError):
        youtube_service.download_video(VIDEO, 360, tmp_path)

    fake_ydl.raised = None
    youtube_service.probe(VIDEO)
    assert fake_ydl.lookups == 2


def test_youtube_may_download_more_than_the_other_social_tools():
    assert youtube_service.MAX_DOWNLOAD_BYTES > social_video_service.MAX_DOWNLOAD_BYTES
    assert youtube_service.DOWNLOAD_SECONDS > social_video_service.DOWNLOAD_SECONDS


# --- Processors ---


def test_a_downloaded_video_is_checked_and_described(tmp_path, fake_ydl, make_video):
    fake_ydl.on_download = _writes(make_video("source.mp4", seconds=1.0, size="640x360"))

    result = youtube_download_processor.process(tmp_path / "out.mp4", url=VIDEO, height=360)

    assert result.output_path.is_file()
    assert result.details["Quality"] == "360p"
    assert result.details["Resolution"] == "640x360"


def test_a_video_at_the_wrong_quality_is_not_saved(tmp_path, fake_ydl, make_video):
    fake_ydl.on_download = _writes(make_video("source.mp4", seconds=1.0, size="320x240"))
    output = tmp_path / "out.mp4"

    with pytest.raises(ValidationError, match="instead of 360p"):
        youtube_download_processor.process(output, url=VIDEO, height=360)

    assert not output.exists()


def test_the_sound_is_encoded_to_mp3_at_the_bitrate_picked(tmp_path, fake_ydl, make_audio):
    fake_ydl.on_download = _writes(make_audio("source.m4a", seconds=2.0))
    output = tmp_path / "out.mp3"

    result = youtube_mp3_processor.process(output, url=VIDEO, kbps=320)

    assert output.read_bytes()[:3] == b"ID3"
    assert result.details["Bitrate"] == "320 kbps"
    assert not (tmp_path / "parts").exists()


def test_an_unknown_bitrate_is_refused(tmp_path, fake_ydl):
    with pytest.raises(ValidationError, match="Bitrate must be"):
        youtube_mp3_processor.process(tmp_path / "out.mp3", url=VIDEO, kbps=64)


# --- API ---


def test_the_info_endpoint_lists_the_qualities(client, fake_ydl):
    body = client.post("/api/v1/tools/youtube-info", json={"url": VIDEO}).json()

    assert body["title"] == "A Test Video"
    assert [quality["label"] for quality in body["qualities"]] == ["1080p", "720p", "360p"]
    assert body["qualities"][0] == {
        "height": 1080, "label": "1080p", "width": 1920, "fps": 60, "hdr": False, "estimated_bytes": 270,
    }
    assert body["audio_kbps"] == 132
    assert body["direct_urls"] == []


def test_the_info_endpoint_refuses_another_host(client, fake_ydl):
    response = client.post("/api/v1/tools/youtube-info", json={"url": "https://evil.test/watch?v=abcdefghijk"})

    assert response.status_code == 400
    assert "Only YouTube links" in response.json()["detail"]


def test_the_video_is_named_after_its_title_and_quality(client, fake_ydl, make_video):
    fake_ydl.on_download = _writes(make_video("source.mp4", seconds=1.0, size="640x360"))

    body = client.post("/api/v1/tools/youtube-download", json={"url": VIDEO, "height": 360}).json()

    assert body["filename"] == "A_Test_Video-360p.mp4"
    assert body["details"]["Resolution"] == "640x360"


def test_the_mp3_is_named_after_the_title(client, fake_ydl, make_audio):
    fake_ydl.on_download = _writes(make_audio("source.m4a", seconds=1.0))

    body = client.post("/api/v1/tools/youtube-mp3", json={"url": VIDEO, "kbps": 192}).json()

    assert body["filename"] == "A_Test_Video.mp3"
    assert body["details"]["Bitrate"] == "192 kbps"


@pytest.mark.parametrize(
    "path, payload",
    [("youtube-download", {"url": VIDEO, "height": 1000}), ("youtube-mp3", {"url": VIDEO, "kbps": 64})],
)
def test_choices_off_the_list_are_refused(client, fake_ydl, path, payload):
    assert client.post(f"/api/v1/tools/{path}", json=payload).status_code == 422


def test_the_youtube_tools_are_off_with_downloads(client, fake_ydl, monkeypatch):
    monkeypatch.setattr(settings, "enable_downloads", False)

    for path, payload in (
        ("youtube-info", {"url": VIDEO}),
        ("youtube-download", {"url": VIDEO, "height": 360}),
        ("youtube-mp3", {"url": VIDEO}),
    ):
        assert client.post(f"/api/v1/tools/{path}", json=payload).status_code == 404
