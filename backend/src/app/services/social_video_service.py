"""Pinterest and Instagram Reels metadata and download, via yt-dlp.

The URL is attacker-controlled input: an unrestricted fetcher would be a
server-side request forgery hole. So only each platform's own hosts are accepted, checked on the parsed host. On
top of that, yt-dlp is limited to the one extractor for the platform, so a
redirect or an unexpected page can never fall through to the generic extractor
and fetch an arbitrary address.

Nothing is re-encoded. Both platforms serve a handful of renditions of a single
upload. The download takes the best one from Pinterest and a smaller one from
Instagram, joins its video and audio, and reports the resolution that came out.

Instagram also serves finished files that any site may fetch. The lookup passes
their addresses on, and the browser then saves the post without this server in
between. Pinterest's servers do not allow that, so its videos can go through a
relay instead: see cloudflare/pinterest-relay.js.
"""

import base64
import hmac
import http.client
import io
import logging
import re
import shutil
import struct
import tempfile
import threading
import time
import urllib.request
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager, nullcontext
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urljoin, urlparse

from PIL import Image, UnidentifiedImageError

from app.config import settings
from app.services.validation_service import ValidationError

logger = logging.getLogger(__name__)

#: A download is stopped at this size, counted over all its files as they arrive, so
#: one huge video cannot fill the disk.
MAX_DOWNLOAD_BYTES = 1024 * 1024 * 1024
#: How long yt-dlp may work on one lookup, and on one download.
LOOKUP_SECONDS = 60
DOWNLOAD_SECONDS = 300
#: A preview thumbnail past this is not a thumbnail.
MAX_THUMBNAIL_BYTES = 4 * 1024 * 1024
#: Previews are scaled down to this, since a phone may wait seconds for a full one.
THUMBNAIL_MAX_PIXELS = 480
#: A reel takes the rendition nearest to this: about 2.5 MB per 10 seconds, and hard
#: to tell from the original. Below about 1000 fine detail visibly smears.
REEL_KBPS = 2000
#: Looked-up details are reused this long, by everyone who asks for the same post.
#: A lookup takes seconds, and too many of them get this address blocked.
METADATA_KEPT_SECONDS = 900
#: About 100 KB each. The oldest goes first.
MAX_KEPT_METADATA = 500
_kept_metadata: dict[tuple[str, str], tuple[float, dict]] = {}
_kept_lock = threading.Lock()
#: Per-socket read timeout, handed to yt-dlp and to every direct fetch. A
#: stalled connection aborts after this.
NETWORK_TIMEOUT_SECONDS = 30

#: How much of a file is read for its size and length, and how long that may hold
#: up the preview.
PEEK_BYTES = 64 * 1024
PEEK_TIMEOUT_SECONDS = 5

#: The one server the relay asks, and how long a link to the relay works.
RELAYED_HOST = "v1.pinimg.com"
RELAY_LINK_SECONDS = 3600

#: How many redirects a pin.it share link may take to reach a pin.
MAX_SHORT_LINK_HOPS = 4


def _base_options() -> dict:
    import imageio_ffmpeg

    return {
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "socket_timeout": NETWORK_TIMEOUT_SECONDS,
        "ffmpeg_location": imageio_ffmpeg.get_ffmpeg_exe(),
        # Never read cookies, config files or plugins from the operator's home
        # directory: this must behave the same for everyone.
        "ignoreconfig": True,
        "no_color": True,
    }


def _limited_downloader(options: dict, seconds: float, max_bytes: int | None = None):
    """yt-dlp that gives up after `seconds`, and once its files pass `max_bytes` together.

    `max_bytes` defaults to MAX_DOWNLOAD_BYTES, read at each call.
    """
    import yt_dlp

    max_bytes = max_bytes or MAX_DOWNLOAD_BYTES

    give_up_at = time.monotonic() + seconds
    received: dict[str, int] = {}

    def check_time() -> None:
        if time.monotonic() > give_up_at:
            raise ValidationError("That took too long, so it was stopped. Try again later.")

    def check_progress(status: dict) -> None:
        check_time()
        received[str(status.get("filename"))] = int(status.get("downloaded_bytes") or 0)
        if max(sum(received.values()), int(status.get("total_bytes") or 0)) > max_bytes:
            raise ValidationError(
                f"That download is over the {max_bytes // 1024**3} GB limit, so it was stopped."
            )

    downloader = yt_dlp.YoutubeDL(options | {"progress_hooks": [check_progress]})
    open_address = downloader.urlopen

    def open_in_time(request):
        check_time()
        return open_address(request)

    downloader.urlopen = open_in_time
    return downloader


def _save_jpeg(image: Image.Image, output: Path | io.BytesIO, quality: int) -> None:
    """Save as JPEG. Transparent areas of a PNG or WebP go white, not black."""
    rgba = image.convert("RGBA")
    flattened = Image.new("RGB", rgba.size, "white")
    flattened.paste(rgba, mask=rgba.getchannel("A"))
    flattened.save(output, "JPEG", quality=quality)


def _fetch_thumbnail(url: str | None, suffixes: tuple[str, ...] | None = None) -> str | None:
    """Fetch the preview image and return it, scaled down, as a data URI.

    Inlined rather than handed over as a link so the browser never contacts
    the platform itself: the network call stays on the server, where it is logged.
    Only addresses on `suffixes` are fetched: Instagram's and Pinterest's by default.
    """
    if not _on_hosts(url or "", suffixes or IMAGE_CDN_SUFFIXES + PINTEREST_IMAGE_CDN_SUFFIXES):
        return None
    try:
        request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with _open_checked(request, timeout=NETWORK_TIMEOUT_SECONDS) as response:
            payload = response.read(MAX_THUMBNAIL_BYTES + 1)
        if len(payload) > MAX_THUMBNAIL_BYTES:
            return None
        preview = io.BytesIO()
        with Image.open(io.BytesIO(payload)) as image:
            image.thumbnail((THUMBNAIL_MAX_PIXELS, THUMBNAIL_MAX_PIXELS))
            _save_jpeg(image, preview, quality=75)
    except Exception:
        logger.info("Thumbnail fetch failed", extra={"event": "social.thumbnail_failed"})
        return None
    return f"data:image/jpeg;base64,{base64.b64encode(preview.getvalue()).decode('ascii')}"


def _safe_name(title: str, fallback: str) -> str:
    """Reduce a title to the character set `file_service.safe_filename` keeps."""
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", title)
    cleaned = re.sub(r"_{2,}", "_", cleaned).strip("._-")
    return cleaned[:80].strip("._-") or fallback


@dataclass(frozen=True)
class Platform:
    key: str
    label: str
    #: The only yt-dlp extractor allowed to run, matched on its exact name.
    extractor: str
    #: Full-match pattern for accepted hosts, so "pinterest.com.evil.test"
    #: cannot slip through.
    host_pattern: re.Pattern[str]
    #: Share-link hosts that redirect to the platform. Resolved here, one hop
    #: at a time, and every hop must land back on an accepted host.
    short_hosts: frozenset[str]
    #: A share link is followed until its path contains this.
    resolved_path_marker: str
    example: str
    fallback_title: str


PINTEREST = Platform(
    key="pinterest",
    label="Pinterest",
    extractor="pinterest",
    host_pattern=re.compile(
        r"(?:[a-z0-9-]+\.)?pinterest\.(?:com|co\.uk|ca|de|fr|es|it|jp|com\.au|"
        r"nz|ie|at|ch|pt|dk|se|nl|be|com\.mx|mx|cl|ph|co\.kr|kr|in|co\.in|ru)"
    ),
    short_hosts=frozenset({"pin.it"}),
    resolved_path_marker="/pin/",
    example="https://www.pinterest.com/pin/...",
    fallback_title="pinterest-video",
)

INSTAGRAM = Platform(
    key="instagram",
    label="Instagram",
    extractor="instagram",
    host_pattern=re.compile(r"(?:www\.)?instagram\.com"),
    short_hosts=frozenset(),
    resolved_path_marker="",
    example="https://www.instagram.com/reel/...",
    fallback_title="instagram-reel",
)

PLATFORMS = {platform.key: platform for platform in (PINTEREST, INSTAGRAM)}


@dataclass(frozen=True)
class MediaInfo:
    title: str
    uploader: str
    #: Seconds. 0 when the metadata carried none.
    duration: int
    #: The preview image as a data URI, or its address on Instagram's servers when
    #: there are `direct_urls`. None when the thumbnail could not be fetched.
    thumbnail: str | None
    #: Height of the best rendition on offer. 0 when the platform reported none.
    height: int
    #: "video", or "image" for a Pinterest photo pin.
    kind: str = "video"
    #: Width of the best rendition or of the photo. 0 when unknown.
    width: int = 0
    #: The finished file on Instagram's servers or the Pinterest relay, for the
    #: browser to fetch itself.
    direct_urls: list[str] = field(default_factory=list)
    #: None when the platform does not say.
    size_bytes: int | None = None


def _host_allowed(platform: Platform, host: str) -> bool:
    return bool(platform.host_pattern.fullmatch(host))


def _parse(platform: Platform, url: str):
    text = (url or "").strip()
    if not text:
        raise ValidationError(f"Paste a {platform.label} link.")
    if "://" not in text:
        text = f"https://{text}"
    try:
        parsed = urlparse(text)
    except ValueError as exc:
        raise ValidationError("That does not look like a link.") from exc
    if parsed.scheme not in ("http", "https"):
        raise ValidationError("Only http and https links are supported.")
    return text, parsed


def _resolve_short_link(platform: Platform, url: str) -> str:
    """Follow a share link's redirects by hand, checking every hop's host."""
    current = url
    for _ in range(MAX_SHORT_LINK_HOPS):
        parsed = urlparse(current)
        host = (parsed.hostname or "").lower()
        on_platform = _host_allowed(platform, host)
        if on_platform and platform.resolved_path_marker in parsed.path:
            return current
        if not on_platform and host not in platform.short_hosts:
            break
        if parsed.scheme != "https":
            break
        connection = http.client.HTTPSConnection(
            host, timeout=NETWORK_TIMEOUT_SECONDS
        )
        try:
            connection.request(
                "HEAD", parsed.path or "/", headers={"User-Agent": "Mozilla/5.0"}
            )
            response = connection.getresponse()
            location = response.getheader("Location")
        except (OSError, http.client.HTTPException) as exc:
            raise ValidationError(
                f"That {platform.label} share link could not be opened."
            ) from exc
        finally:
            connection.close()
        if not location:
            break
        current = urljoin(current, location)
    raise ValidationError(
        f"That share link does not lead to a {platform.label} video."
    )


def validate_url(platform: Platform, url: str) -> str:
    """Accept only a link on the platform's own hosts, and return it normalised.

    A share link (pin.it) is resolved to the pin it points at, so yt-dlp only
    ever sees an accepted host.
    """
    text, parsed = _parse(platform, url)
    host = (parsed.hostname or "").lower()
    if _host_allowed(platform, host):
        return text
    if host in platform.short_hosts:
        return _resolve_short_link(platform, text)
    raise ValidationError(
        f"Only {platform.label} links are supported. This tool does not fetch "
        "arbitrary URLs."
    )


def _options(platform: Platform) -> dict:
    return _base_options() | {"allowed_extractors": [platform.extractor]}


def _friendly_error(platform: Platform, exc: Exception) -> ValidationError:
    """Translate yt-dlp's failures into something a person can act on."""
    if isinstance(exc, ValidationError):
        return ValidationError(str(exc))
    text = str(exc).lower()
    if "no suitable extractor" in text or "unsupported url" in text:
        if platform is INSTAGRAM:
            return ValidationError("That link is not an Instagram Reel or video post.")
        return ValidationError("That link is not a Pinterest pin.")
    if "no video formats" in text or "no video" in text:
        return ValidationError(f"That {platform.label} post has no video.")
    if "private" in text:
        return ValidationError(f"That {platform.label} post is private.")
    if any(marker in text for marker in ("login", "log in", "rate-limit", "rate limit", "cookies")):
        return ValidationError(
            f"{platform.label} asked for a login before serving this video. Only "
            "public posts work, and repeated requests from one address get "
            "blocked for a while; try again later."
        )
    if "not found" in text or "unavailable" in text or "404" in text:
        return ValidationError(f"That {platform.label} post is unavailable.")
    return ValidationError(f"The video could not be read from {platform.label}.")


def _post_key(tool: str, target: str) -> tuple[str, str]:
    """One key per post. Share links to it differ only in the query, which tells who shared it."""
    parsed = urlparse(target)
    return tool, f"{parsed.hostname}{parsed.path.rstrip('/')}"


def _kept(key: tuple[str, str]) -> dict | None:
    read_at, info = _kept_metadata.get(key, (0.0, None))
    return info if time.monotonic() - read_at < METADATA_KEPT_SECONDS else None


def _keep(key: tuple[str, str], info: dict) -> None:
    """Keep what was read, unless a slide came back empty: the next try may get all of it."""
    slides = info.get("entries") or [info]
    if not all(slide and (slide.get("formats") or _largest_image(slide)) for slide in slides):
        return
    with _kept_lock:
        _kept_metadata.pop(key, None)
        while len(_kept_metadata) >= MAX_KEPT_METADATA:
            del _kept_metadata[next(iter(_kept_metadata))]
        _kept_metadata[key] = (time.monotonic(), info)


def _forget(key: tuple[str, str]) -> None:
    """Drop a post whose media addresses may have expired, so the next try reads them again."""
    with _kept_lock:
        _kept_metadata.pop(key, None)


@contextmanager
def _forget_on_failure(key: tuple[str, str]) -> Iterator[None]:
    try:
        yield
    except Exception:
        _forget(key)
        raise


def _read_metadata(platform: Platform, url: str) -> dict:
    """Read a post's metadata without downloading anything, or reuse a recent read.

    A Pinterest photo pin has no formats; `ignore_no_formats_error` keeps its
    metadata, image URLs included, instead of failing the lookup.
    """
    target = validate_url(platform, url)
    key = _post_key(platform.key, target)
    if (info := _kept(key)) is not None:
        return info

    options = _options(platform) | {"skip_download": True}
    if platform is PINTEREST:
        options["ignore_no_formats_error"] = True

    try:
        with _limited_downloader(options, LOOKUP_SECONDS) as ydl:
            info = ydl.extract_info(target, download=False)
    except Exception as exc:
        logger.warning(
            "Social video metadata lookup failed",
            extra={
                "event": "social_video.probe_failed",
                "platform": platform.key,
                "reason": type(exc).__name__,
            },
        )
        raise _friendly_error(platform, exc) from exc

    _keep(key, info)
    return info


def _first_entry(info: dict) -> dict:
    """The post itself, or the first slide of a carousel."""
    if info.get("_type") != "playlist":
        return info
    return next((entry for entry in info.get("entries") or [] if entry), {})


def _on_hosts(url: str, suffixes: tuple[str, ...]) -> bool:
    parsed = urlparse(url)
    return parsed.scheme == "https" and (parsed.hostname or "").lower().endswith(suffixes)


def _finished_video(info: dict, suffixes: tuple[str, ...]) -> str | None:
    """The best file with picture and sound in one. DASH renditions hold only one, HLS is a playlist."""
    return next(
        (
            entry["url"]
            for entry in reversed(info.get("formats") or [])
            if not str(entry.get("format_id")).startswith("dash-")
            and not str(entry.get("protocol")).startswith("m3u8")
            and _on_hosts(entry.get("url") or "", suffixes)
        ),
        None,
    )


def _relay_link(url: str) -> str | None:
    """A signed link to a Pinterest video through the relay, or None when it cannot go there."""
    base, secret = settings.pinterest_relay_url, settings.pinterest_relay_secret
    parsed = urlparse(url)
    if not base or not secret or parsed.hostname != RELAYED_HOST:
        return None
    expires = int(time.time()) + RELAY_LINK_SECONDS
    signature = hmac.digest(
        secret.get_secret_value().strip().encode(), f"{parsed.path}:{expires}".encode(), "sha256"
    ).hex()
    return f"{base.rstrip('/')}{parsed.path}?expires={expires}&signature={signature}"


def _video_seconds(start: bytes) -> int:
    """An MP4's length from its movie header, or 0 when these first bytes do not hold it."""
    at = start.find(b"mvhd")
    if at < 0:
        return 0
    # After the name: version and flags, two dates, then the timescale and the length.
    layout, skip = (">IQ", 24) if start[at + 4 : at + 5] == b"\x01" else (">II", 16)
    try:
        timescale, length = struct.unpack_from(layout, start, at + skip)
    except struct.error:
        return 0
    return round(length / timescale) if timescale else 0


class _RefuseRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_details) -> None:
        return None


#: Opens an address whose host was checked. A redirect is an error, since it could
#: lead to any other host.
_open_checked = urllib.request.build_opener(_RefuseRedirects).open


def _peek(url: str) -> tuple[int, int]:
    """A file's size and, for a video, its length in seconds. 0 for what is unknown."""
    headers = {"User-Agent": "Mozilla/5.0", "Range": f"bytes=0-{PEEK_BYTES - 1}"}
    try:
        with _open_checked(
            urllib.request.Request(url, headers=headers), timeout=PEEK_TIMEOUT_SECONDS
        ) as response:
            whole = (response.headers.get("Content-Range") or "").rpartition("/")[2]
            size = int(whole or response.headers.get("Content-Length") or 0)
            return size, _video_seconds(response.read(PEEK_BYTES))
    except (OSError, ValueError, http.client.HTTPException):
        return 0, 0


def _size_and_length(urls: list[str]) -> tuple[int | None, int]:
    """The combined size of the files, None unless every one is known, and a single video's length."""
    if not urls:
        return None, 0
    with ThreadPoolExecutor(max_workers=8) as pool:
        facts = list(pool.map(_peek, urls))
    sizes = [size for size, _ in facts]
    return sum(sizes) if all(sizes) else None, facts[0][1] if len(facts) == 1 else 0


def _preview(url: str | None, direct_urls: list[str]) -> str | None:
    """The preview's own address where the browser contacts Instagram anyway, else inlined."""
    if direct_urls and _on_hosts(url or "", IMAGE_CDN_SUFFIXES):
        return url
    return _fetch_thumbnail(url)


def probe(platform: Platform, url: str, *, for_preview: bool = True) -> MediaInfo:
    """Read a post's details: its best video, or for a Pinterest photo pin, the photo.

    A download passes `for_preview=False` to skip the picture and the size, which take more requests.
    """
    info = _first_entry(_read_metadata(platform, url))

    formats = info.get("formats") or ([info] if info.get("url") else [])
    video_formats = [
        entry
        for entry in formats
        if entry.get("height") or entry.get("vcodec") not in (None, "none")
    ]
    if not video_formats:
        image = _largest_image(info) if platform is PINTEREST else None
        if image is None:
            raise ValidationError(f"That {platform.label} post has no video.")
        return MediaInfo(
            title=str(info.get("title") or info.get("description") or "pinterest-photo")[:200],
            uploader=str(info.get("uploader") or info.get("channel") or ""),
            duration=0,
            thumbnail=_fetch_thumbnail(image["url"] if for_preview else None),
            height=int(image.get("height") or 0),
            kind="image",
            width=int(image.get("width") or 0),
            size_bytes=(
                _size_and_length([image["url"]])[0]
                if for_preview and _on_hosts(image["url"], PINTEREST_IMAGE_CDN_SUFFIXES)
                else None
            ),
        )

    suffixes = IMAGE_CDN_SUFFIXES if platform is INSTAGRAM else PINTEREST_IMAGE_CDN_SUFFIXES
    finished = _finished_video(info, suffixes)
    heights = {entry.get("url"): int(entry.get("height") or 0) for entry in video_formats}
    best_height = max(heights.values())
    if platform is INSTAGRAM:
        direct = finished
    else:
        # A pin with a sharper HLS version is left to `download`, which can join it.
        direct = _relay_link(finished) if finished and heights.get(finished, 0) >= best_height else None
    direct_urls = [direct] if direct else []
    size_bytes, seconds = _size_and_length([finished] if finished and for_preview else [])
    return MediaInfo(
        title=str(info.get("title") or info.get("description") or platform.fallback_title)[:200],
        uploader=str(info.get("uploader") or info.get("channel") or ""),
        duration=int(info.get("duration") or 0) or seconds,
        thumbnail=_preview(info.get("thumbnail") if for_preview else None, direct_urls),
        direct_urls=direct_urls,
        size_bytes=size_bytes,
        height=best_height,
        width=max((int(entry.get("width") or 0) for entry in video_formats), default=0),
    )


def safe_title(platform: Platform, title: str) -> str:
    """Reduce a post title to something safe to use as a filename."""
    return _safe_name(title, platform.fallback_title)


def download(platform: Platform, url: str, target_dir: Path) -> Path:
    """Fetch the best rendition of `url`, or a smaller one of a reel, and return the file."""
    target = validate_url(platform, url)
    info = _first_entry(_read_metadata(platform, target))
    options = _options(platform) | {
        "format": "bestvideo*+bestaudio/best",
        "merge_output_format": "mp4",
        "outtmpl": str(target_dir / "download.%(ext)s"),
        "retries": 2,
        "fragment_retries": 2,
    }
    if platform is INSTAGRAM:
        options["format_sort"] = [f"vbr~{REEL_KBPS}"]

    try:
        with _limited_downloader(options, DOWNLOAD_SECONDS) as ydl:
            # A copy, because yt-dlp writes its choices into what it is given.
            ydl.process_ie_result(ydl.sanitize_info(info), download=True)
    except Exception as exc:
        _forget(_post_key(platform.key, target))
        logger.warning(
            "Social video download failed",
            extra={
                "event": "social_video.download_failed",
                "platform": platform.key,
                "reason": type(exc).__name__,
            },
        )
        raise _friendly_error(platform, exc) from exc

    produced = sorted(target_dir.glob("download.*"))
    if not produced:
        raise ValidationError("The download produced no file.")
    return produced[0]


#: Instagram serves photos and videos from its own CDN. A media URL comes from
#: yt-dlp's metadata, never from the caller, but is still checked against these
#: suffixes before it is fetched or passed on.
IMAGE_CDN_SUFFIXES = (".fbcdn.net", ".cdninstagram.com")
#: Pinterest serves pin photos from i.pinimg.com, checked the same way.
PINTEREST_IMAGE_CDN_SUFFIXES = (".pinimg.com",)
#: A post photo past this is not a photo.
MAX_IMAGE_BYTES = 50 * 1024 * 1024


@dataclass(frozen=True)
class PostItem:
    #: "video" or "image".
    kind: str
    width: int
    height: int


@dataclass(frozen=True)
class PostInfo:
    title: str
    uploader: str
    thumbnail: str | None
    items: list[PostItem]
    #: Every slide's file on Instagram's servers, or empty when one has none.
    direct_urls: list[str] = field(default_factory=list)
    size_bytes: int | None = None
    #: Seconds, for a post that is one video. 0 otherwise.
    duration: int = 0


def _largest_image(entry: dict) -> dict | None:
    """The biggest photo candidate. yt-dlp orders candidates best-last, so when
    Instagram omits sizes the last one wins the tie."""
    candidates = [
        thumbnail for thumbnail in entry.get("thumbnails") or [] if thumbnail.get("url")
    ]
    ranked = max(
        enumerate(candidates),
        key=lambda pair: (int(pair[1].get("width") or 0) * int(pair[1].get("height") or 0), pair[0]),
        default=None,
    )
    return ranked[1] if ranked else None


def _post_items(info: dict) -> list[tuple[int, dict, PostItem]]:
    """Pair every slide of a post with its 1-based position and what it is."""
    entries = info.get("entries") or [info]
    items = []
    for position, entry in enumerate(entries, start=1):
        if not entry:
            continue
        formats = [entry_format for entry_format in entry.get("formats") or [] if entry_format.get("url")]
        if formats:
            height = max((int(entry_format.get("height") or 0) for entry_format in formats), default=0)
            width = max((int(entry_format.get("width") or 0) for entry_format in formats), default=0)
            items.append((position, entry, PostItem(kind="video", width=width, height=height)))
        elif image := _largest_image(entry):
            items.append(
                (
                    position,
                    entry,
                    PostItem(
                        kind="image",
                        width=int(image.get("width") or 0),
                        height=int(image.get("height") or 0),
                    ),
                )
            )
    return items


def _skip_photo_slides(info: dict, *, incomplete: bool = False) -> str | None:
    """yt-dlp match filter: a slide with no video formats is a photo, fetched separately."""
    if "formats" in info and not info.get("formats"):
        return "photo slide, fetched separately"
    return None


#: yt-dlp's extractor for Instagram Stories and Highlights. It needs a signed-in session.
STORY_EXTRACTOR = "instagram:story"
STORY_NOT_SET_UP = "Instagram Story download is not set up on this server yet."
NO_STORY_VIDEOS = "That story has no videos to save. Photo stories are not supported yet."


def validate_story_url(url: str) -> str:
    """Accept only a Story or Highlight link on Instagram's own hosts."""
    target = validate_url(INSTAGRAM, url)
    parts = [part for part in urlparse(target).path.split("/") if part]
    if len(parts) < 2 or parts[0] != "stories" or (parts[1] == "highlights" and len(parts) < 3):
        raise ValidationError("That is not an Instagram Story link. Open the story and copy its link.")
    return target


@contextmanager
def _story_cookies() -> Iterator[str]:
    """A private copy of the Instagram cookies, since yt-dlp writes back to the file it reads."""
    source = settings.instagram_cookies_file
    if source is None or not Path(source).is_file():
        raise ValidationError(STORY_NOT_SET_UP)
    with tempfile.TemporaryDirectory(prefix="yogan-ig-") as folder:
        copy = Path(folder) / "cookies.txt"
        shutil.copyfile(source, copy)
        yield str(copy)


def _story_error(exc: Exception) -> ValidationError:
    """Stories fail mostly on the sign-in, which only the operator can fix."""
    if isinstance(exc, ValidationError):
        return ValidationError(str(exc))
    text = str(exc).lower()
    if any(marker in text for marker in ("log in", "login", "unreachable", "cookies", "checkpoint")):
        return ValidationError(
            "Instagram refused this server's sign-in. Its Instagram cookies need to be exported again."
        )
    if "not found" in text or "404" in text or "unavailable" in text:
        return ValidationError("That story is gone. Stories last 24 hours unless they are in a Highlight.")
    return ValidationError("The story could not be read from Instagram.")


def _extract_post(url: str, target_dir: Path | None, *, story: bool = False) -> dict:
    """Read a post, or reuse a recent read, or download its videos when `target_dir` is given.

    Photo slides have no formats. Reading, `ignore_no_formats_error` keeps them
    in the metadata with their image URLs. Downloading, yt-dlp forces that
    error regardless, so photo slides are filtered out before it reaches them;
    `download_post` only downloads at all when the post has a video.

    With `story`, the link is a Story or Highlight, read with the Story extractor
    signed in with the operator's Instagram cookies.
    """
    target = validate_story_url(url) if story else validate_url(INSTAGRAM, url)
    key = _post_key("instagram-story" if story else "instagram-post", target)
    if target_dir is None and (info := _kept(key)) is not None:
        return info
    options = _options(INSTAGRAM) | {"ignore_no_formats_error": True}
    if story:
        options["allowed_extractors"] = [STORY_EXTRACTOR]
    if target_dir is None:
        options |= {"skip_download": True}
    else:
        options |= {
            "format": "bestvideo*+bestaudio/best",
            "merge_output_format": "mp4",
            "outtmpl": str(target_dir / "item-%(playlist_index|1)s.%(ext)s"),
            "match_filter": _skip_photo_slides,
            "retries": 2,
            "fragment_retries": 2,
        }

    try:
        with _story_cookies() if story else nullcontext() as cookies:
            if cookies:
                options["cookiefile"] = cookies
            with _limited_downloader(
                options, LOOKUP_SECONDS if target_dir is None else DOWNLOAD_SECONDS
            ) as ydl:
                info = ydl.extract_info(target, download=target_dir is not None)
    except Exception as exc:
        _forget(key)
        logger.warning(
            "Instagram post lookup failed",
            extra={
                "event": "social_video.story_failed" if story else "social_video.post_failed",
                "download": target_dir is not None,
                "reason": type(exc).__name__,
            },
        )
        raise (_story_error(exc) if story else _friendly_error(INSTAGRAM, exc)) from exc

    if target_dir is None:
        _keep(key, info)
    return info


def _first_line(caption: str | None) -> str:
    """A caption's first line, which is what a person would call the post."""
    return next((line.strip() for line in (caption or "").splitlines() if line.strip()), "")[:120]


def _slide_url(entry: dict, item: PostItem) -> str | None:
    """A slide's own file. Photos that are not JPEG are left to `download_post`, which converts them."""
    if item.kind == "video":
        return _finished_video(entry, IMAGE_CDN_SUFFIXES)
    url = _largest_image(entry)["url"]
    parsed = urlparse(url)
    # "dst-webp" in the query makes the server send WebP under a .jpg name.
    is_jpeg = parsed.path.lower().endswith((".jpg", ".jpeg")) and (
        "dst-" not in parsed.query or "dst-jpg" in parsed.query
    )
    return url if is_jpeg and _on_hosts(url, IMAGE_CDN_SUFFIXES) else None


def probe_post(url: str, *, for_preview: bool = True, story: bool = False) -> PostInfo:
    """Read a post's details and list the photos and videos in it. `for_preview` as in `probe`.

    With `story`, the link is a Story or Highlight; see `_extract_post`.
    """
    return describe_post(
        _extract_post(url, None, story=story),
        for_preview=for_preview,
        nothing_found=(
            NO_STORY_VIDEOS if story else "That Instagram post has no photos or videos to save."
        ),
        fallback_title=INSTAGRAM.fallback_title,
    )


def describe_post(
    info: dict, *, for_preview: bool, nothing_found: str, fallback_title: str
) -> PostInfo:
    """A post's details from what was read of it. Threads posts, on the same servers, come here too."""
    slides = _post_items(info)
    items = [item for _, _, item in slides]
    if not items:
        raise ValidationError(nothing_found)

    cover = _largest_image(info) or next(
        (_largest_image(entry) for entry in info.get("entries") or [] if entry and _largest_image(entry)),
        None,
    )
    direct_urls = [_slide_url(entry, item) for _, entry, item in slides]
    if not all(direct_urls):
        direct_urls = []
    size_bytes, seconds = _size_and_length(direct_urls if for_preview else [])
    return PostInfo(
        title=_first_line(info.get("description")) or str(info.get("title") or fallback_title),
        uploader=str(info.get("channel") or info.get("uploader") or ""),
        thumbnail=_preview(cover["url"] if cover and for_preview else None, direct_urls),
        items=items,
        direct_urls=direct_urls,
        size_bytes=size_bytes,
        duration=seconds,
    )


def _fetch_image(url: str, output_path: Path, platform: Platform = INSTAGRAM) -> Path:
    """Fetch one photo from the platform's image CDN and save it as a JPEG."""
    if platform is PINTEREST:
        suffixes, referer = PINTEREST_IMAGE_CDN_SUFFIXES, "https://www.pinterest.com/"
    else:
        suffixes, referer = IMAGE_CDN_SUFFIXES, "https://www.instagram.com/"
    if not _on_hosts(url, suffixes):
        raise ValidationError(
            f"{platform.label} pointed a photo at an unexpected host. Nothing was saved."
        )

    request = urllib.request.Request(
        url, headers={"User-Agent": "Mozilla/5.0", "Referer": referer}
    )
    try:
        with _open_checked(request, timeout=NETWORK_TIMEOUT_SECONDS) as response:
            payload = response.read(MAX_IMAGE_BYTES + 1)
    except OSError as exc:
        raise ValidationError("A photo in that post could not be fetched.") from exc
    if len(payload) > MAX_IMAGE_BYTES:
        raise ValidationError("A photo in that post is too large to save.")

    try:
        with Image.open(io.BytesIO(payload)) as image:
            if image.format == "JPEG":
                output_path.write_bytes(payload)
            else:
                _save_jpeg(image, output_path, quality=95)
    except (UnidentifiedImageError, OSError) as exc:
        raise ValidationError("A photo in that post is not a readable image.") from exc
    return output_path


def download_post(url: str, target_dir: Path, *, story: bool = False) -> list[Path]:
    """Save every photo and video in a post or story, in slide order, and return the files."""
    target = validate_story_url(url) if story else validate_url(INSTAGRAM, url)
    with _forget_on_failure(_post_key("instagram-story" if story else "instagram-post", target)):
        return _save_slides(url, target_dir, story=story)


def _save_slides(url: str, target_dir: Path, *, story: bool = False) -> list[Path]:
    items = _post_items(_extract_post(url, None, story=story))
    if any(item.kind == "video" for _, _, item in items):
        _extract_post(url, target_dir, story=story)
    saved = []
    for number, (position, entry, item) in enumerate(items, start=1):
        if item.kind == "video":
            merged = target_dir / f"item-{position}.mp4"
            produced = [merged] if merged.is_file() else sorted(target_dir.glob(f"item-{position}.*"))
            if not produced:
                raise ValidationError(f"Video {number} in that post could not be downloaded.")
            saved.append(produced[0].rename(target_dir / f"{number:02d}{produced[0].suffix}"))
        else:
            saved.append(_fetch_image(_largest_image(entry)["url"], target_dir / f"{number:02d}.jpg"))
    if not saved:
        raise ValidationError(
            NO_STORY_VIDEOS if story else "That Instagram post has no photos or videos to save."
        )
    return saved


def download_image(platform: Platform, url: str, output_path: Path) -> Path:
    """Save a Pinterest photo pin's full-size original as a JPEG at `output_path`."""
    target = validate_url(platform, url)
    image = _largest_image(_read_metadata(platform, target))
    if image is None:
        raise ValidationError(f"That {platform.label} pin has no photo to save.")
    with _forget_on_failure(_post_key(platform.key, target)):
        return _fetch_image(image["url"], output_path, platform)
