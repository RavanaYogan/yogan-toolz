"""Threads video download, read from the post's public page.

yt-dlp has no Threads extractor. Threads puts a post's details in its web page as
JSON, for anyone to see without signing in, so this reads them there. The videos
are on the same Meta servers as Instagram's, each a finished MP4 with its sound,
and everything after reading the page (kept lookups, checked hosts, previews, the
browser fetching the files itself) is the social video service's own.

The URL is attacker-controlled input. Only Threads' own hosts are accepted, the
post's code is read out of the link, and the only page ever fetched is one rebuilt
from that code. A redirect is followed only to Threads itself, and media addresses
only on Meta's own servers.

Threads can change its page at any time. Then no post is found in it, and the tool
says so rather than saving something wrong.
"""

import json
import logging
import re
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

from app.services import social_video_service as social
from app.services.validation_service import ValidationError

logger = logging.getLogger(__name__)

#: Hosts a link may be on. Compared with the parsed host, never as a substring.
HOSTS = frozenset({"threads.com", "www.threads.com", "threads.net", "www.threads.net"})
#: The one host whose pages are read.
PAGE_HOST = "www.threads.com"
POST_CODE = re.compile(r"[A-Za-z0-9_-]{5,64}")
#: A post's page is about 1 MB.
MAX_PAGE_BYTES = 12 * 1024 * 1024
CHUNK_BYTES = 256 * 1024
#: Threads leaves the post out of the page unless the request is for a page to look at.
PAGE_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html",
    "Accept-Language": "en-US,en;q=0.9",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "none",
}
PAGE_DATA = re.compile(r'<script type="application/json"[^>]*>(.*?)</script>', re.DOTALL)
FALLBACK_TITLE = "threads-video"
NO_VIDEO = (
    "That Threads post has no video. If the video is in a post it quotes, open that "
    "post and copy its link."
)
TOO_SLOW = "That took too long, so it was stopped. Try again later."


def post_code(url: str) -> str:
    """The code of the post a Threads link points at.

    Raises
    ------
    ValidationError
        If the text is not a link, not on a Threads host, or names no single post.
    """
    text = (url or "").strip()
    if not text:
        raise ValidationError("Paste a Threads link.")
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
            "Only Threads links are supported. This tool does not fetch arbitrary URLs."
        )

    parts = [part for part in parsed.path.split("/") if part]
    if len(parts) >= 3 and parts[0].startswith("@") and parts[1] == "post":
        candidate = parts[2]
    elif len(parts) >= 2 and parts[0] == "t":
        candidate = parts[1]
    else:
        candidate = ""
    if not POST_CODE.fullmatch(candidate):
        raise ValidationError("That link is not one Threads post. Open the post and copy its link.")
    return candidate


class _StayOnThreads(urllib.request.HTTPRedirectHandler):
    """Threads sends a post's short address on to its full one. Any other host is refused."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urlparse(newurl)
        if target.scheme != "https" or target.netloc.lower() != PAGE_HOST:
            return None
        return super().redirect_request(req, fp, code, msg, headers, newurl)


_open_page = urllib.request.build_opener(_StayOnThreads).open


def _fetch_page(code: str) -> str:
    give_up_at = time.monotonic() + social.LOOKUP_SECONDS
    request = urllib.request.Request(f"https://{PAGE_HOST}/t/{code}", headers=PAGE_HEADERS)
    page = bytearray()
    with _open_page(request, timeout=social.NETWORK_TIMEOUT_SECONDS) as response:
        while chunk := response.read(CHUNK_BYTES):
            page += chunk
            if len(page) > MAX_PAGE_BYTES:
                raise ValidationError("That Threads page is too large to read.")
            if time.monotonic() > give_up_at:
                raise ValidationError(TOO_SLOW)
    return page.decode("utf-8", errors="replace")


def _videos(post: dict) -> list[dict]:
    """The post's own videos in order, or the one from an Instagram post it shares."""
    own = [item for item in post.get("carousel_media") or [post] if item.get("video_versions")]
    linked = (post.get("text_post_app_info") or {}).get("linked_inline_media") or {}
    return own or [item for item in linked.get("carousel_media") or [linked] if item.get("video_versions")]


def _find_post(page: str, code: str) -> dict | None:
    """The post with this code in the page's data. The page also holds replies and other posts."""
    found = None
    for data in PAGE_DATA.findall(page):
        if f'"{code}"' not in data:
            continue
        try:
            waiting = [json.loads(data)]
        except (ValueError, RecursionError):
            continue
        while waiting:
            node = waiting.pop()
            if isinstance(node, list):
                waiting.extend(node)
            elif isinstance(node, dict):
                if node.get("code") == code and "media_type" in node:
                    if _videos(node):
                        return node
                    found = found or node
                waiting.extend(node.values())
    return found


def _entry(video: dict) -> dict:
    """One video in the shape the social video service works with, best file last."""
    versions = [version for version in video["video_versions"] if version.get("url")]
    # Threads lists the best first, so equal sizes keep that one last.
    versions = sorted(
        reversed(versions),
        key=lambda version: int(version.get("width") or 0) * int(version.get("height") or 0),
    )
    images = (video.get("image_versions2") or {}).get("candidates") or []
    return {
        "formats": [
            {
                "format_id": str(version.get("type")),
                "protocol": "https",
                "url": version["url"],
                "width": version.get("width"),
                "height": version.get("height"),
            }
            for version in versions
        ],
        "thumbnails": [image for image in images if image.get("url")],
    }


def _read(code: str) -> dict:
    """A post's videos and caption, or a read of them from the last few minutes."""
    key = ("threads", code)
    if (info := social._kept(key)) is not None:
        return info
    try:
        post = _find_post(_fetch_page(code), code)
    except ValidationError:
        raise
    except urllib.error.HTTPError as exc:
        _log_failure("lookup", exc)
        if exc.code == 429:
            raise ValidationError(
                "Threads is refusing requests from this server for a while. Try again later."
            ) from exc
        raise ValidationError("That Threads post is unavailable.") from exc
    except Exception as exc:
        _log_failure("lookup", exc)
        raise ValidationError("The post could not be read from Threads. Try again later.") from exc

    if post is None:
        logger.warning("Threads post not in its page", extra={"event": "threads.post_missing"})
        raise ValidationError(
            "That Threads post could not be read. It may be deleted, or from a private account."
        )
    videos = _videos(post)
    if not videos:
        raise ValidationError(NO_VIDEO)
    username = str((post.get("user") or {}).get("username") or "")
    info = {
        "title": f"Threads video by {username}" if username else FALLBACK_TITLE,
        "description": str((post.get("caption") or {}).get("text") or ""),
        "channel": username,
        "entries": [_entry(video) for video in videos],
    }
    social._keep(key, info)
    return info


def _log_failure(step: str, exc: Exception) -> None:
    logger.warning(
        "Threads request failed",
        extra={"event": f"threads.{step}_failed", "reason": type(exc).__name__},
    )


def probe(url: str, *, for_preview: bool = True) -> social.PostInfo:
    """Read a post's details and list the videos in it. Its photos are left out.

    A download passes `for_preview=False` to skip the picture and the size, which take more requests.
    """
    return social.describe_post(
        _read(post_code(url)),
        for_preview=for_preview,
        nothing_found=NO_VIDEO,
        fallback_title=FALLBACK_TITLE,
    )


def safe_title(title: str) -> str:
    """Reduce a post's caption to something safe to use as a filename."""
    return social._safe_name(title, FALLBACK_TITLE)


def download(url: str, target_dir: Path) -> list[Path]:
    """Save every video in a post, in order, and return the files."""
    code = post_code(url)
    give_up_at = time.monotonic() + social.DOWNLOAD_SECONDS
    received = 0
    saved = []
    with social._forget_on_failure(("threads", code)):
        for number, entry in enumerate(_read(code)["entries"], start=1):
            address = social._finished_video(entry, social.IMAGE_CDN_SUFFIXES)
            if address is None:
                raise ValidationError(
                    "Threads pointed a video at an unexpected host. Nothing was saved."
                )
            path = target_dir / f"{number:02d}.mp4"
            request = urllib.request.Request(address, headers={"User-Agent": "Mozilla/5.0"})
            try:
                with (
                    social._open_checked(request, timeout=social.NETWORK_TIMEOUT_SECONDS) as response,
                    path.open("wb") as output,
                ):
                    while chunk := response.read(CHUNK_BYTES):
                        received += len(chunk)
                        if received > social.MAX_DOWNLOAD_BYTES:
                            raise ValidationError(
                                f"That download is over the {social.MAX_DOWNLOAD_BYTES // 1024**3} GB "
                                "limit, so it was stopped."
                            )
                        if time.monotonic() > give_up_at:
                            raise ValidationError(TOO_SLOW)
                        output.write(chunk)
            except OSError as exc:
                _log_failure("download", exc)
                raise ValidationError(
                    f"Video {number} in that post could not be downloaded. Try again."
                ) from exc
            saved.append(path)
    return saved
