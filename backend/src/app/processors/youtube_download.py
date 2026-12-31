"""YouTube download (MP4 at a chosen quality) and YouTube to MP3.

Library: yt-dlp, and the bundled ffmpeg to join picture and sound or to encode
MP3. Every file is re-opened before it is handed over: a video must decode at the
quality that was picked, and an MP3 must decode as sound, or nothing is saved.
"""

import shutil
from pathlib import Path

from app.processors.base import Outcome, PDFProcessor
from app.processors.social_video_download import _format_bytes
from app.services import ffmpeg_service, youtube_service
from app.services.validation_service import ValidationError, validation_service

#: How far the saved picture may differ from the stream picked, in pixels.
SIZE_SLACK = 2


def _duration(seconds: float) -> str:
    minutes, rest = divmod(round(seconds), 60)
    return f"{minutes} min {rest} s" if minutes else f"{rest} s"


class YouTubeDownloadProcessor(PDFProcessor):
    name = "youtube_download"

    def _run(self, output_path: Path, *, url: str, height: int) -> Outcome:
        produced, quality = youtube_service.download_video(url, height, output_path.parent)
        if produced != output_path:
            shutil.move(str(produced), str(output_path))

        try:
            info = validation_service.inspect_video(output_path)
        except ValidationError:
            output_path.unlink(missing_ok=True)
            raise ValidationError("YouTube did not return a playable video. Nothing was saved.") from None

        # Compared side by side, so a tall Short and a wide film both check out.
        wanted = sorted((quality.width, quality.stream_height))
        got = sorted((info.width, info.height))
        if quality.width and any(abs(a - b) > SIZE_SLACK for a, b in zip(wanted, got)):
            output_path.unlink(missing_ok=True)
            raise ValidationError(
                f"YouTube sent {info.width}x{info.height} instead of {quality.label}. Nothing was saved."
            )

        details = {
            "Source": "YouTube",
            "Quality": quality.label + (" HDR" if quality.hdr else ""),
            "Resolution": f"{info.width}x{info.height}",
        }
        if quality.fps:
            details["Frame rate"] = f"{quality.fps} fps"
        details["Duration"] = _duration(info.duration) if info.duration else "unknown"
        details["Size"] = _format_bytes(output_path.stat().st_size)
        return Outcome(details=details)


youtube_download_processor = YouTubeDownloadProcessor()


class YouTubeMp3Processor(PDFProcessor):
    name = "youtube_mp3"

    def _run(self, output_path: Path, *, url: str, kbps: int) -> Outcome:
        if kbps not in youtube_service.MP3_KBPS:
            raise ValidationError(
                f"Bitrate must be one of: {', '.join(str(rate) for rate in youtube_service.MP3_KBPS)} kbps."
            )
        parts_dir = output_path.parent / "parts"
        parts_dir.mkdir(exist_ok=True)
        try:
            source, video = youtube_service.download_audio(url, parts_dir)
            ffmpeg_service.run(
                [
                    "-i", str(source),
                    "-vn", "-map", "0:a:0",
                    "-c:a", "libmp3lame", "-b:a", f"{kbps}k",
                    "-metadata", f"title={video.title}",
                    "-metadata", f"artist={video.uploader}",
                    "-id3v2_version", "3",
                    str(output_path),
                ],
                operation=self.name,
                step="encode",
                media="audio",
            )
        finally:
            shutil.rmtree(parts_dir, ignore_errors=True)

        try:
            info = validation_service.inspect_audio(output_path)
        except ValidationError:
            output_path.unlink(missing_ok=True)
            raise ValidationError("YouTube did not return playable sound. Nothing was saved.") from None

        return Outcome(
            details={
                "Source": "YouTube",
                "Bitrate": f"{kbps} kbps",
                "Duration": _duration(info.duration) if info.duration else "unknown",
                "Size": _format_bytes(output_path.stat().st_size),
            }
        )


youtube_mp3_processor = YouTubeMp3Processor()
