"""Pinterest, Instagram and Threads download.

Library: yt-dlp, the bundled ffmpeg to mux, zipfile (stdlib) for carousels.
Every produced video is re-opened before it is handed over, so a page that
yielded only audio, a still image or a truncated stream fails here instead of
arriving as a broken download.
"""

import shutil
import zipfile
from pathlib import Path

from app.processors.base import Outcome, PDFProcessor
from app.services import social_video_service, threads_service
from app.services.validation_service import ValidationError, validation_service


def _format_bytes(count: int) -> str:
    if count >= 1024 * 1024 * 1024:
        return f"{count / (1024 * 1024 * 1024):.2f} GB"
    if count >= 1024 * 1024:
        return f"{count / (1024 * 1024):.1f} MB"
    return f"{max(count // 1024, 1)} KB"


class SocialVideoDownloadProcessor(PDFProcessor):
    name = "social_video_download"

    def _run(self, output_path: Path, *, platform: str, url: str) -> Outcome:
        source = social_video_service.PLATFORMS[platform]
        if output_path.suffix == ".jpg":
            # A Pinterest photo pin: the original image, not a video.
            social_video_service.download_image(source, url, output_path)
            image = validation_service.inspect_image(output_path)
            return Outcome(
                details={
                    "Source": source.label,
                    "Resolution": f"{image.width}x{image.height}",
                    "Size": _format_bytes(output_path.stat().st_size),
                }
            )

        # yt-dlp names the file itself, so it downloads beside the reserved
        # output and is moved onto it once there is something to move.
        produced = social_video_service.download(source, url, output_path.parent)
        if produced != output_path:
            shutil.move(str(produced), str(output_path))

        try:
            info = validation_service.inspect_video(output_path)
        except ValidationError:
            output_path.unlink(missing_ok=True)
            raise ValidationError(
                f"{source.label} did not return a playable video. Nothing was saved."
            ) from None

        return Outcome(
            details={
                "Source": source.label,
                "Resolution": f"{info.width}x{info.height}",
                "Duration": f"{info.duration:.0f}s" if info.duration else "unknown",
                "Size": _format_bytes(output_path.stat().st_size),
            }
        )


social_video_download_processor = SocialVideoDownloadProcessor()


def _describe_items(photos: int, videos: int) -> str:
    """'1 photo, 2 videos', leaving out a kind the post does not have."""
    parts = [
        f"{count} {word}{'' if count == 1 else 's'}"
        for count, word in ((photos, "photo"), (videos, "video"))
        if count
    ]
    return ", ".join(parts)


class InstagramPostDownloadProcessor(PDFProcessor):
    """One photo or video comes back as itself; a carousel comes back as a ZIP."""

    name = "instagram_post_download"
    source = "Instagram"

    def _save(self, url: str, parts_dir: Path, story: bool) -> list[Path]:
        if story:
            return social_video_service.download_post(url, parts_dir, story=True)
        return social_video_service.download_post(url, parts_dir)

    def _run(self, output_path: Path, *, url: str, story: bool = False) -> Outcome:
        parts_dir = output_path.parent / "parts"
        parts_dir.mkdir(exist_ok=True)
        try:
            saved = self._save(url, parts_dir, story)
            for part in saved:
                if part.suffix == ".mp4":
                    try:
                        validation_service.inspect_video(part)
                    except ValidationError:
                        raise ValidationError(
                            f"{self.source} did not return a playable video. Nothing was saved."
                        ) from None

            videos = sum(1 for part in saved if part.suffix == ".mp4")
            details = {"Source": self.source, "Items": _describe_items(len(saved) - videos, videos)}
            if output_path.suffix == ".zip":
                with zipfile.ZipFile(output_path, "w", zipfile.ZIP_STORED) as archive:
                    for part in saved:
                        archive.write(part, arcname=part.name)
                details["Size"] = _format_bytes(output_path.stat().st_size)
                return Outcome(details=details, expected_files=len(saved))

            if len(saved) != 1 or saved[0].suffix != output_path.suffix:
                raise ValidationError("That post changed while it was being saved. Try again.")
            shutil.move(str(saved[0]), str(output_path))
            details["Size"] = _format_bytes(output_path.stat().st_size)
            return Outcome(details=details)
        finally:
            shutil.rmtree(parts_dir, ignore_errors=True)


instagram_post_download_processor = InstagramPostDownloadProcessor()


class ThreadsDownloadProcessor(InstagramPostDownloadProcessor):
    """The videos of a Threads post, checked and packed as Instagram's are."""

    name = "threads_download"
    source = "Threads"

    def _save(self, url: str, parts_dir: Path, story: bool) -> list[Path]:
        return threads_service.download(url, parts_dir)


threads_download_processor = ThreadsDownloadProcessor()
