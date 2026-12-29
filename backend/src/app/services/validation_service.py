"""Shared PDF inspection: input validation and post-processing output validation.

Processors must not re-implement this. Tool-specific rules (e.g. "at least two
files to merge") belong in the processor or its request schema, not here.
"""

import logging
import re
import subprocess
import zipfile
from dataclasses import dataclass
from pathlib import Path

import imageio_ffmpeg
from pypdf import PdfReader
from pypdf.errors import PdfReadError

logger = logging.getLogger(__name__)

PDF_SIGNATURE = b"%PDF-"
#: How ffmpeg recognises a playlist, in lower case: HLS and ffconcat by their first words,
#: IMF and DASH by words anywhere at the start.
PLAYLIST_STARTS = (b"#extm3u", b"ffconcat version")
IMF_PLAYLIST = b"<compositionplaylist"
DASH_PROFILES = (b"dash:profile", b"3gpp:pss:profile:dash1")
#: ffmpeg looks no further than this to recognise a format.
PROBE_BYTES = 1024 * 1024
#: Decoding a long recording to a null sink still takes a few seconds.
AUDIO_DECODE_TIMEOUT_SECONDS = 60
SUPPORTED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP", "TIFF", "BMP"}


class ValidationError(Exception):
    """Input failed validation. Maps to a 4xx response."""


class OutputValidationError(Exception):
    """A processor produced an unusable file. Maps to a 5xx response."""


@dataclass(frozen=True)
class PDFInfo:
    page_count: int
    encrypted: bool



@dataclass(frozen=True)
class ArchiveInfo:
    file_count: int


@dataclass(frozen=True)
class ZipInfo:
    #: Files in the archive, folders not counted.
    entry_count: int


@dataclass(frozen=True)
class PresentationInfo:
    slide_count: int


@dataclass(frozen=True)
class ImageInfo:
    width: int
    height: int
    image_format: str


@dataclass(frozen=True)
class VideoInfo:
    width: int
    height: int
    #: Seconds. 0.0 when the container carries no duration, as for some streams.
    duration: float
    fps: float
    codec: str


@dataclass(frozen=True)
class AudioInfo:
    #: Seconds. 0.0 when ffmpeg's stderr carried no parseable Duration line.
    duration: float


def _decoded_audio_duration(path: Path) -> float | None:
    """Decode the first audio stream to a null sink and return its length in seconds.

    None when ffmpeg cannot decode one. The length comes from the stderr banner,
    or the last progress time when the container does not declare one.
    """
    try:
        completed = subprocess.run(
            [
                imageio_ffmpeg.get_ffmpeg_exe(),
                "-nostdin",
                "-hide_banner",
                "-i",
                str(path),
                "-map",
                "0:a:0",
                "-f",
                "null",
                "-",
            ],
            capture_output=True,
            text=True,
            timeout=AUDIO_DECODE_TIMEOUT_SECONDS,
            check=False,
        )
    except subprocess.TimeoutExpired:
        return None
    if completed.returncode != 0:
        return None
    stamps = re.findall(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", completed.stderr)
    if not stamps:
        stamps = re.findall(r"time=(\d+):(\d+):(\d+(?:\.\d+)?)", completed.stderr)[-1:]
    if not stamps:
        return 0.0
    hours, minutes, seconds = stamps[0]
    return int(hours) * 3600 + int(minutes) * 60 + float(seconds)


def _id3_tag_bytes(header: bytes) -> int:
    """The size of the ID3v2 tag that begins with `header`, or 0. Older ffmpeg versions look behind it."""
    if len(header) < 10 or not header.startswith(b"ID3"):
        return 0
    size = 0
    for byte in header[6:10]:
        size = size << 7 | byte & 0x7F
    has_footer = header[5] & 0x10
    return 10 + size + (10 if has_footer else 0)


def _refuse_playlist(path: Path) -> None:
    """A playlist holds no media: ffmpeg would open whatever files on this server it names."""
    with path.open("rb") as handle:
        start = handle.read(PROBE_BYTES)
        handle.seek(_id3_tag_bytes(start[:10]))
        first_words = handle.read(32).lower()
    start = start.lower()
    is_dash = b"<mpd" in start and any(profile in start for profile in DASH_PROFILES)
    if first_words.startswith(PLAYLIST_STARTS) or IMF_PLAYLIST in start or is_dash:
        raise ValidationError("That is a playlist, not a recording. Upload the file it plays.")


class ValidationService:
    def has_pdf_signature(self, path: Path) -> bool:
        with path.open("rb") as handle:
            return handle.read(len(PDF_SIGNATURE)) == PDF_SIGNATURE

    def inspect_pdf(self, path: Path) -> PDFInfo:
        """Validate a PDF is readable and return its basic metadata.

        Encrypted PDFs are reported, not rejected: tools like Unlock PDF need them.
        """
        if not path.is_file() or path.stat().st_size == 0:
            raise ValidationError("File is empty or missing.")
        if not self.has_pdf_signature(path):
            raise ValidationError("File is not a PDF.")

        try:
            reader = PdfReader(path)
        except (PdfReadError, OSError, ValueError) as exc:
            raise ValidationError("PDF could not be opened.") from exc

        if reader.is_encrypted:
            # Page count is unreadable until decrypted; empty-password PDFs still open.
            try:
                if reader.decrypt("") == 0:
                    return PDFInfo(page_count=0, encrypted=True)
            except (PdfReadError, NotImplementedError):
                return PDFInfo(page_count=0, encrypted=True)

        try:
            return PDFInfo(page_count=len(reader.pages), encrypted=reader.is_encrypted)
        except (PdfReadError, ValueError) as exc:
            raise ValidationError("PDF structure is unreadable.") from exc

    def inspect_zip(self, path: Path) -> ZipInfo:
        """Validate an uploaded ZIP opens and holds at least one file."""
        if not path.is_file() or path.stat().st_size == 0:
            raise ValidationError("File is empty or missing.")
        try:
            with zipfile.ZipFile(path) as archive:
                entry_count = sum(1 for info in archive.infolist() if not info.is_dir())
        except (zipfile.BadZipFile, OSError, ValueError) as exc:
            raise ValidationError("File is not a readable ZIP archive.") from exc
        if entry_count == 0:
            raise ValidationError("The ZIP archive is empty.")
        return ZipInfo(entry_count=entry_count)

    def inspect_image(self, path: Path) -> ImageInfo:
        """Validate an uploaded image and return its dimensions and format."""
        from PIL import Image, UnidentifiedImageError

        if not path.is_file() or path.stat().st_size == 0:
            raise ValidationError("File is empty or missing.")

        try:
            with Image.open(path) as image:
                image.verify()
            with Image.open(path) as image:
                image_format = image.format or ""
                width, height = image.size
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise ValidationError("File is not a readable image.") from exc

        if image_format not in SUPPORTED_IMAGE_FORMATS:
            supported = ", ".join(sorted(SUPPORTED_IMAGE_FORMATS))
            raise ValidationError(
                f"{image_format or 'That'} images are not supported. Use: {supported}."
            )
        return ImageInfo(width=width, height=height, image_format=image_format)

    def inspect_video(self, path: Path) -> VideoInfo:
        """Validate an uploaded video and return its stream metadata.

        Decoding is the validation: the bundled ffmpeg opens the file and reports
        the first video stream, so a mislabelled or truncated file fails here
        rather than halfway through a conversion.
        """
        import imageio_ffmpeg

        if not path.is_file() or path.stat().st_size == 0:
            raise ValidationError("File is empty or missing.")
        _refuse_playlist(path)

        reader = None
        try:
            reader = imageio_ffmpeg.read_frames(path, bits_per_pixel=24)
            meta = next(reader)
        except (RuntimeError, OSError, StopIteration, ValueError) as exc:
            raise ValidationError(
                "File is not a readable video, or its format is unsupported."
            ) from exc
        finally:
            if reader is not None:
                reader.close()

        width, height = meta.get("size", (0, 0))
        if width <= 0 or height <= 0:
            raise ValidationError("Video has no usable picture stream.")

        return VideoInfo(
            width=int(width),
            height=int(height),
            duration=float(meta.get("duration") or 0.0),
            fps=float(meta.get("fps") or 0.0),
            codec=str(meta.get("codec") or ""),
        )

    def inspect_audio(self, path: Path) -> AudioInfo:
        """Validate an uploaded audio file, or any file with a sound track, and measure it.

        Decoding is the validation, as for video: a file that only claims to be audio fails here.
        """
        if not path.is_file() or path.stat().st_size == 0:
            raise ValidationError("File is empty or missing.")
        _refuse_playlist(path)
        duration = _decoded_audio_duration(path)
        if duration is None:
            raise ValidationError(
                "File is not readable audio, or its format is unsupported."
            )
        return AudioInfo(duration=duration)

    def validate_animation_output(self, path: Path, min_frames: int = 2) -> ImageInfo:
        """Verify a produced GIF is readable and actually animated.

        `validate_image_output` would pass a single-frame GIF, which is a silent
        failure for a tool whose whole point is motion.
        """
        from PIL import Image, UnidentifiedImageError

        info = self.validate_image_output(path)
        try:
            with Image.open(path) as image:
                frames = getattr(image, "n_frames", 1)
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            path.unlink(missing_ok=True)
            raise OutputValidationError("Output animation is not readable.") from exc

        if frames < min_frames:
            path.unlink(missing_ok=True)
            raise OutputValidationError(
                f"Output has {frames} frame(s); expected at least {min_frames}."
            )
        return info

    def validate_video_output(self, path: Path) -> VideoInfo:
        """Verify a produced video before any success is reported.

        Mirrors validate_output: re-decodes the file with the same probe used
        on uploads, and deletes it on failure so nothing unusable is
        downloadable.
        """
        try:
            if not path.is_file():
                raise OutputValidationError("Output video was not created.")
            if path.stat().st_size == 0:
                raise OutputValidationError("Output video is empty.")
            try:
                return self.inspect_video(path)
            except ValidationError as exc:
                raise OutputValidationError("Output video is not readable.") from exc
        except OutputValidationError:
            path.unlink(missing_ok=True)
            raise

    def validate_audio_output(self, path: Path) -> AudioInfo:
        """Verify a produced audio file before any success is reported.

        There is no bundled ffprobe to ask for stream metadata, so this
        re-decodes the file to a null output and reads the duration ffmpeg reports.
        """
        try:
            if not path.is_file():
                raise OutputValidationError("Output audio was not created.")
            if path.stat().st_size == 0:
                raise OutputValidationError("Output audio is empty.")
            duration = _decoded_audio_duration(path)
            if duration is None:
                raise OutputValidationError("Output audio is not readable.")
            return AudioInfo(duration=duration)
        except OutputValidationError:
            path.unlink(missing_ok=True)
            raise

    def validate_archive_output(
        self, path: Path, expected_files: int | None = None
    ) -> ArchiveInfo:
        """Verify a produced ZIP before any success is reported.

        Mirrors validate_output: deletes the archive on failure so nothing
        unusable is downloadable.
        """
        try:
            if not path.is_file():
                raise OutputValidationError("Output archive was not created.")
            if path.stat().st_size == 0:
                raise OutputValidationError("Output archive is empty.")

            try:
                with zipfile.ZipFile(path) as archive:
                    if archive.testzip() is not None:
                        raise OutputValidationError("Output archive is corrupt.")
                    file_count = len(archive.namelist())
            except zipfile.BadZipFile as exc:
                raise OutputValidationError("Output is not a valid ZIP.") from exc

            if file_count == 0:
                raise OutputValidationError("Output archive contains no files.")
            if expected_files is not None and file_count != expected_files:
                raise OutputValidationError(
                    f"Archive has {file_count} files, expected {expected_files}."
                )
            return ArchiveInfo(file_count=file_count)
        except OutputValidationError:
            path.unlink(missing_ok=True)
            raise

    def validate_presentation_output(
        self, path: Path, expected_slides: int | None = None
    ) -> PresentationInfo:
        """Verify a produced PowerPoint file opens and has the slides it should.

        Mirrors validate_output: deletes the file on failure.
        """
        from pptx import Presentation
        from pptx.exc import PackageNotFoundError

        try:
            if not path.is_file() or path.stat().st_size == 0:
                raise OutputValidationError("Output presentation was not created.")
            try:
                slide_count = len(Presentation(str(path)).slides)
            except (PackageNotFoundError, zipfile.BadZipFile, KeyError, ValueError) as exc:
                raise OutputValidationError("Output presentation is not readable.") from exc
            if slide_count == 0:
                raise OutputValidationError("Output presentation has no slides.")
            if expected_slides is not None and slide_count != expected_slides:
                raise OutputValidationError(
                    f"Presentation has {slide_count} slides, expected {expected_slides}."
                )
            return PresentationInfo(slide_count=slide_count)
        except OutputValidationError:
            path.unlink(missing_ok=True)
            raise

    def validate_image_output(self, path: Path) -> ImageInfo:
        """Verify a produced image before any success is reported.

        Mirrors validate_output: deletes the file on failure so nothing unusable
        is downloadable.
        """
        from PIL import Image, UnidentifiedImageError

        try:
            if not path.is_file():
                raise OutputValidationError("Output image was not created.")
            if path.stat().st_size == 0:
                raise OutputValidationError("Output image is empty.")

            try:
                with Image.open(path) as image:
                    image.verify()
                with Image.open(path) as image:
                    return ImageInfo(
                        width=image.size[0],
                        height=image.size[1],
                        image_format=image.format or "",
                    )
            except (UnidentifiedImageError, OSError, ValueError) as exc:
                raise OutputValidationError("Output is not a readable image.") from exc
        except OutputValidationError:
            path.unlink(missing_ok=True)
            raise

    def validate_output(
        self,
        path: Path,
        expected_pages: int | None = None,
        expect_encrypted: bool = False,
    ) -> PDFInfo:
        """Verify a produced PDF before any success is reported.

        Deletes the file on failure so no invalid output is ever downloadable.

        `expect_encrypted` inverts the check for Protect PDF: its output must be
        encrypted, and its pages are deliberately unreadable without the
        password — so the encryption itself is what gets verified.
        """
        try:
            if not path.is_file():
                raise OutputValidationError("Output file was not created.")
            if path.stat().st_size == 0:
                raise OutputValidationError("Output file is empty.")
            if not self.has_pdf_signature(path):
                raise OutputValidationError("Output is not a valid PDF.")

            try:
                reader = PdfReader(path)
                encrypted = reader.is_encrypted
            except (PdfReadError, OSError, ValueError) as exc:
                raise OutputValidationError("Output PDF is not readable.") from exc

            if encrypted != expect_encrypted:
                raise OutputValidationError(
                    "Output was not encrypted."
                    if expect_encrypted
                    else "Output is unexpectedly encrypted."
                )

            if encrypted:
                # Pages cannot be counted without the password, by design.
                return PDFInfo(page_count=0, encrypted=True)

            try:
                page_count = len(reader.pages)
            except (PdfReadError, ValueError) as exc:
                raise OutputValidationError("Output PDF is not readable.") from exc

            if expected_pages is not None and page_count != expected_pages:
                raise OutputValidationError(
                    f"Output has {page_count} pages, expected {expected_pages}."
                )
            return PDFInfo(page_count=page_count, encrypted=False)
        except OutputValidationError:
            path.unlink(missing_ok=True)
            raise


validation_service = ValidationService()
