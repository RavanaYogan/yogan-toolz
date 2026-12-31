"""YouTube video and MP3 download, via yt-dlp.

The video tool offers each quality from 8K down to 360p that a video really has,
and the download comes out at exactly that quality. Above 360p YouTube serves
picture and sound as separate streams, so a download takes one of each and joins
them into an MP4 with the bundled ffmpeg, without re-encoding. Which picture stream
is taken matters as much as its size:

- the ordinary (SDR) version before HDR, which looks washed out on most screens;
- up to 1080p, H.264, which plays on every device; above that YouTube only has
  VP9 and AV1, and VP9 plays on more of them;
- the plain HTTPS streams, which carry YouTube's own quality names.

The MP3 tool takes the best sound stream; the processor encodes it at the bitrate
picked. Neither tool takes the "DRC" sound streams, whose volume YouTube has
levelled out.

The URL is attacker-controlled input. Only YouTube's own hosts are accepted, the
video id is read out of the link, and yt-dlp only ever sees a plain watch link
rebuilt from that id, with its single-video YouTube extractor the only one allowed.
A playlist or channel link can never fan out into many downloads.

YouTube hides its stream addresses behind a JavaScript puzzle. The yt-dlp-ejs
package holds the solver and Deno runs it, inside Deno's sandbox. Without Deno
only the lowest qualities appear.
"""

import logging
import re
import shutil
from dataclasses import dataclass
from functools import cache
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from app.services import social_video_service as social
from app.services.validation_service import ValidationError

logger = logging.getLogger(__name__)

#: The qualities offered, highest first, by the height YouTube names them after.
QUALITY_LADDER = (4320, 2160, 1440, 1080, 720, 480, 360)
#: Offered only for old uploads that have nothing from 360p up.
LOW_RUNGS = (240, 144)
QUALITY_LABELS = {
    4320: "8K",
    2160: "4K",
    1440: "1440p",
    1080: "1080p",
    720: "720p",
    480: "480p",
    360: "360p",
    240: "240p",
    144: "144p",
}
#: MP3 bitrates offered, in kbit/s.
MP3_KBPS = (320, 256, 192, 128)
#: Up to this quality the H.264 stream is taken, since it plays on every device.
H264_UP_TO = 1080
#: Picture codecs by preference above H264_UP_TO: VP9 plays on more devices than AV1.
CODEC_ORDER = ("avc1", "vp9", "vp09", "av01")

#: A 4K video runs to about 1 GB per 10 minutes, so YouTube gets a bigger cap and
#: more time than the other social tools.
MAX_DOWNLOAD_BYTES = 4 * 1024 * 1024 * 1024
DOWNLOAD_SECONDS = 1800

#: Hosts a link may be on. Compared with the parsed host, never as a substring.
HOSTS = frozenset(
    {
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "youtu.be",
        "youtube-nocookie.com",
        "www.youtube-nocookie.com",
    }
)
#: First path parts that are followed by the video id: /shorts/<id>, /live/<id>...
ID_PATHS = frozenset({"shorts", "live", "embed", "v"})
VIDEO_ID = re.compile(r"[A-Za-z0-9_-]{11}")
#: YouTube's names for its qualities: "2160p60 HDR" is 2160.
QUALITY_NAME = re.compile(r"(\d{3,4})p")
#: Preview images come from YouTube's image servers only.
THUMBNAIL_SUFFIXES = (".ytimg.com",)
FALLBACK_TITLE = "youtube-video"


@dataclass(frozen=True)
class Quality:
    height: int
    label: str
    format_id: str
    width: int
    #: The stream's own height. Differs from `height` for tall and very wide videos.
    stream_height: int
    fps: int
    hdr: bool
    #: Estimated bytes for picture and sound together. 0 when YouTube gave no size.
    estimated_bytes: int
    #: True for the old combined streams, which already carry sound.
    has_audio: bool = False


@dataclass(frozen=True)
class VideoInfo:
    video_id: str
    title: str
    uploader: str
    #: Seconds. 0 when unknown.
    duration: int
    #: The preview image as a data URI, so the browser never asks YouTube itself.
    thumbnail: str | None
    qualities: list[Quality]
    #: Bitrate of the best sound stream, in kbit/s. 0 when unknown.
    audio_kbps: int


def video_id(url: str) -> str:
    """The id of the video a YouTube link points at.

    Raises
    ------
    ValidationError
        If the text is not a link, not on a YouTube host, or names no single video.
    """
    text = (url or "").strip()
    if not text:
        raise ValidationError("Paste a YouTube link.")
    if "://" not in text:
        text = f"https://{text}"
    try:
        parsed = urlparse(text)
        host = (parsed.hostname or "").lower()
    except ValueError as exc:
        raise ValidationError("That does not look like a link.") from exc
    if parsed.scheme not in ("http", "https"):
        raise ValidationError("Only http and https links are supported.")
    if host not in HOSTS:
        raise ValidationError(
            "Only YouTube links are supported. This tool does not fetch arbitrary URLs."
        )

    parts = [part for part in parsed.path.split("/") if part]
    if host == "youtu.be":
        candidate = parts[0] if parts else ""
    elif parts[:1] == ["watch"]:
        candidate = (parse_qs(parsed.query).get("v") or [""])[0]
    elif len(parts) >= 2 and parts[0] in ID_PATHS:
        candidate = parts[1]
    else:
        candidate = ""
    if not VIDEO_ID.fullmatch(candidate):
        raise ValidationError(
            "That link is not one YouTube video. Open the video and copy its link."
        )
    return candidate


def watch_url(video: str) -> str:
    return f"https://www.youtube.com/watch?v={video}"


@cache
def _deno() -> str | None:
    """Deno from the deno package, else from PATH. None, with a warning, when there is none."""
    try:
        import deno

        found = deno.find_deno_bin()
    except Exception:
        found = shutil.which("deno")
    if not found:
        logger.warning(
            "Deno not found: YouTube will offer low qualities only",
            extra={"event": "youtube.no_js_runtime"},
        )
    return found


def _options() -> dict:
    options = social._base_options() | {
        "allowed_extractors": ["youtube"],
        "noplaylist": True,
    }
    if runtime := _deno():
        options["js_runtimes"] = {"deno": {"path": runtime}}
    return options


def _friendly_error(exc: Exception) -> ValidationError:
    """Translate yt-dlp's failures into something a person can act on.

    Order matters: YouTube says "Sign in" in its private-video and age messages too.
    """
    if isinstance(exc, ValidationError):
        return ValidationError(str(exc))
    text = str(exc).lower()
    if "private video" in text:
        return ValidationError("That video is private.")
    if "members-only" in text or "join this channel" in text:
        return ValidationError("That video is for channel members only.")
    if "confirm your age" in text or "age-restricted" in text or "inappropriate" in text:
        return ValidationError("That video is age-restricted, so it can't be downloaded.")
    if "not a bot" in text or "sign in" in text or "429" in text or "too many requests" in text:
        return ValidationError(
            "YouTube asked this server to sign in, which it does after many requests "
            "from one address. Try again later."
        )
    if "will begin" in text or "premieres" in text:
        return ValidationError("That video hasn't started yet.")
    if "copyright" in text or "terminated" in text:
        return ValidationError("That video was taken down.")
    if "unavailable" in text or "not available" in text or "removed" in text:
        return ValidationError("That video is unavailable.")
    if "unsupported url" in text or "no suitable extractor" in text:
        return ValidationError("That link is not a YouTube video.")
    return ValidationError("The video could not be read from YouTube.")


def _read(video: str) -> dict:
    """A video's metadata, or a read of it from the last few minutes."""
    key = ("youtube", video)
    if (info := social._kept(key)) is not None:
        return info
    options = _options() | {"skip_download": True}
    try:
        with social._limited_downloader(options, social.LOOKUP_SECONDS) as ydl:
            info = ydl.extract_info(watch_url(video), download=False)
    except Exception as exc:
        logger.warning(
            "YouTube lookup failed",
            extra={"event": "youtube.probe_failed", "reason": type(exc).__name__},
        )
        raise _friendly_error(exc) from exc

    status = info.get("live_status")
    if info.get("is_live") or status in ("is_live", "post_live"):
        raise ValidationError("That is a live stream. Download it once it has ended and YouTube has saved it.")
    if status == "is_upcoming":
        raise ValidationError("That video hasn't started yet.")
    social._keep(key, info)
    return info


def _size(entry: dict) -> int:
    return int(entry.get("filesize") or entry.get("filesize_approx") or 0)


def _is_drc(entry: dict) -> bool:
    return "drc" in f"{entry.get('format_id')} {entry.get('format_note')}".lower()


def _rung(entry: dict) -> int | None:
    """The quality a picture stream counts as, by YouTube's own name for it."""
    if entry.get("vcodec") in (None, "none") or entry.get("protocol") != "https":
        return None
    if match := QUALITY_NAME.match(str(entry.get("format_note") or "")):
        value = int(match.group(1))
    else:
        width, height = int(entry.get("width") or 0), int(entry.get("height") or 0)
        value = min(width, height) if width and height else height
    return value if value in QUALITY_LABELS else None


def _codec_rank(entry: dict, rung: int) -> int:
    codec = str(entry.get("vcodec") or "").lower()
    order = CODEC_ORDER if rung <= H264_UP_TO else CODEC_ORDER[1:]
    return next((index for index, name in enumerate(order) if codec.startswith(name)), len(order))


def _audio_streams(formats: list[dict]) -> list[dict]:
    """Sound-only HTTPS streams, DRC versions left out unless there is nothing else."""
    streams = [
        entry
        for entry in formats
        if entry.get("vcodec") in (None, "none")
        and entry.get("acodec") not in (None, "none")
        and entry.get("protocol") == "https"
    ]
    plain = [entry for entry in streams if not _is_drc(entry)]
    return plain or streams


def _best_audio(formats: list[dict], ext: str | None = None) -> dict | None:
    """The original-language sound stream with the highest bitrate, of `ext` when given."""
    streams = [entry for entry in _audio_streams(formats) if ext is None or entry.get("ext") == ext]
    return max(
        streams,
        key=lambda entry: (
            int(entry.get("language_preference") or 0),
            float(entry.get("abr") or entry.get("tbr") or 0),
        ),
        default=None,
    )


def _qualities(info: dict) -> list[Quality]:
    formats = info.get("formats") or []
    audio = _best_audio(formats, "m4a") or _best_audio(formats)
    audio_bytes = _size(audio) if audio else 0

    by_rung: dict[int, list[dict]] = {}
    for entry in formats:
        if (rung := _rung(entry)) is not None:
            by_rung.setdefault(rung, []).append(entry)

    ladder = QUALITY_LADDER if any(rung in by_rung for rung in QUALITY_LADDER) else LOW_RUNGS
    qualities = []
    for rung in ladder:
        candidates = by_rung.get(rung)
        if not candidates:
            continue
        picked = min(
            candidates,
            key=lambda entry: (
                entry.get("acodec") not in (None, "none"),
                (entry.get("dynamic_range") or "SDR") != "SDR",
                _codec_rank(entry, rung),
                -float(entry.get("fps") or 0),
                -_size(entry),
            ),
        )
        has_audio = picked.get("acodec") not in (None, "none")
        video_bytes = _size(picked)
        qualities.append(
            Quality(
                height=rung,
                label=QUALITY_LABELS[rung],
                format_id=str(picked["format_id"]),
                width=int(picked.get("width") or 0),
                stream_height=int(picked.get("height") or 0),
                fps=round(float(picked.get("fps") or 0)),
                hdr=(picked.get("dynamic_range") or "SDR") != "SDR",
                estimated_bytes=(video_bytes + (0 if has_audio else audio_bytes)) if video_bytes else 0,
                has_audio=has_audio,
            )
        )
    return qualities


def probe(url: str, *, for_preview: bool = True) -> VideoInfo:
    """Read a video's details and the qualities it really has.

    A download passes `for_preview=False` to skip fetching the picture.
    """
    video = video_id(url)
    info = _read(video)
    qualities = _qualities(info)
    best_audio = _best_audio(info.get("formats") or [])
    if not qualities and best_audio is None:
        raise ValidationError("YouTube offered nothing to download for that video. Try again later.")
    return VideoInfo(
        video_id=video,
        title=str(info.get("title") or FALLBACK_TITLE)[:200],
        uploader=str(info.get("uploader") or info.get("channel") or ""),
        duration=int(info.get("duration") or 0),
        thumbnail=social._fetch_thumbnail(info.get("thumbnail"), THUMBNAIL_SUFFIXES) if for_preview else None,
        qualities=qualities,
        audio_kbps=round(float(best_audio.get("abr") or best_audio.get("tbr") or 0)) if best_audio else 0,
    )


def safe_title(title: str) -> str:
    """Reduce a video title to something safe to use as a filename."""
    return social._safe_name(title, FALLBACK_TITLE)


def _unpicked(info: dict) -> dict:
    """`info` without the streams yt-dlp picked when it read the video.

    Reading the details already picks yt-dlp's default streams and copies their
    fields to the top. Left there, a download of one stream on its own (the sound for
    an MP3) would fetch the old pick instead.
    """
    picked = set().union(*(entry.keys() for entry in info.get("formats") or []))
    picked |= {"requested_formats", "requested_downloads", "requested_subtitles"}
    return {key: value for key, value in info.items() if key == "formats" or key not in picked}


def _fetch(video: str, info: dict, options: dict, target_dir: Path, stem: str) -> Path:
    """Download what `options` select from the already-read `info` into `target_dir`."""
    options = options | {
        "outtmpl": str(target_dir / f"{stem}.%(ext)s"),
        "retries": 2,
        "fragment_retries": 2,
    }
    try:
        with social._limited_downloader(options, DOWNLOAD_SECONDS, MAX_DOWNLOAD_BYTES) as ydl:
            # A copy, because yt-dlp writes its choices into what it is given.
            ydl.process_ie_result(ydl.sanitize_info(_unpicked(info)), download=True)
    except Exception as exc:
        social._forget(("youtube", video))
        logger.warning(
            "YouTube download failed",
            extra={"event": "youtube.download_failed", "reason": type(exc).__name__},
        )
        raise _friendly_error(exc) from exc

    produced = [path for path in sorted(target_dir.glob(f"{stem}.*")) if path.suffix != ".part"]
    if not produced:
        raise ValidationError("The download produced no file.")
    return produced[0]


def download_video(url: str, height: int, target_dir: Path) -> tuple[Path, Quality]:
    """Fetch the video at exactly `height` into `target_dir`, as an MP4.

    Raises
    ------
    ValidationError
        If the link is not one YouTube video, the quality is off the ladder or not
        offered for this video, or YouTube refuses.
    """
    if height not in QUALITY_LABELS:
        raise ValidationError(
            f"Quality must be one of: {', '.join(QUALITY_LABELS[rung] for rung in QUALITY_LABELS)}."
        )
    video = video_id(url)
    info = _read(video)
    quality = next((option for option in _qualities(info) if option.height == height), None)
    if quality is None:
        raise ValidationError(f"{QUALITY_LABELS[height]} is not available for that video.")

    if quality.has_audio:
        selector = quality.format_id
    else:
        audio = _best_audio(info.get("formats") or [], "m4a") or _best_audio(info.get("formats") or [])
        if audio is None:
            raise ValidationError("YouTube offered no sound for that video. Try again later.")
        selector = f"{quality.format_id}+{audio['format_id']}"
    options = _options() | {"format": selector, "merge_output_format": "mp4"}
    return _fetch(video, info, options, target_dir, "video"), quality


def download_audio(url: str, target_dir: Path) -> tuple[Path, VideoInfo]:
    """Fetch the video's best sound stream into `target_dir`, as YouTube serves it."""
    video = video_id(url)
    info = _read(video)
    audio = _best_audio(info.get("formats") or [])
    if audio is None:
        raise ValidationError("YouTube offered no sound for that video. Try again later.")
    options = _options() | {"format": str(audio["format_id"])}
    return _fetch(video, info, options, target_dir, "audio"), probe(url, for_preview=False)
