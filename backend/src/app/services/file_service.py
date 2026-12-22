"""Upload intake and result registration. The only place files enter the workspace."""

import hashlib
import logging
import re
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import BinaryIO

from app.config import settings
from app.logging_config import file_label
from app.services import image_service
from app.services.text_service import decode_text
from app.services.auth_service import current_owner
from app.services.validation_service import ValidationError, validation_service
from app.services.workspace_service import RESULTS, UPLOADS, workspace_service

logger = logging.getLogger(__name__)

_UNSAFE_CHARS = re.compile(r"[^A-Za-z0-9._-]")
CHUNK_SIZE = 1024 * 1024
#: Keyed uploads take one of these locks, so a retry waits for the attempt it repeats.
_KEY_LOCKS = [threading.Lock() for _ in range(64)]


@dataclass(frozen=True)
class StoredFile:
    file_id: str
    filename: str
    path: Path
    #: 0 when the file was not opened, as for damaged_pdf.
    page_count: int
    encrypted: bool
    kind: str = "pdf"
    #: Display facts about the upload, e.g. a video's duration and resolution.
    details: dict[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class StoredResult:
    result_id: str
    filename: str
    path: Path


def safe_filename(name: str, fallback: str = "document.pdf") -> str:
    cleaned = _UNSAFE_CHARS.sub("_", Path(name).name).strip("._")
    return cleaned[:120] or fallback


def _owned(meta: dict) -> bool:
    """True when the entry belongs to the caller. Both None when auth is off."""
    return meta.get("owner") == current_owner.get()


def keyed_file_id(upload_key: str, kind: str) -> str:
    """The id every attempt of one upload shares. Another user's same key differs."""
    seed = f"{current_owner.get()}:{kind}:{upload_key}"
    return hashlib.sha256(seed.encode()).hexdigest()[:32]


class FileService:
    def __init__(self):
        self.workspace = workspace_service
        self.validator = validation_service

    def save_upload(
        self,
        source: BinaryIO,
        filename: str,
        kind: str = "pdf",
        upload_key: str | None = None,
        limit: int | None = None,
    ) -> StoredFile:
        """Store an upload. One repeated with the same key returns the first copy.

        `limit` replaces the ordinary size limit, for large videos.
        """
        if limit is None:
            limit = (
                settings.max_unchecked_upload_bytes
                if kind == "any"
                else settings.max_upload_bytes
            )
        if upload_key is None:
            return self._store_upload(source, filename, kind, limit)

        file_id = keyed_file_id(upload_key, kind)
        with _KEY_LOCKS[int(file_id, 16) % len(_KEY_LOCKS)]:
            try:
                return self.get_upload(file_id)
            except ValidationError:
                pass  # Not stored yet, or already expired - store it now.
            leftover = self.workspace.entry_path(UPLOADS, file_id)
            if leftover is not None:
                self.workspace.delete_entry(leftover)
            return self._store_upload(source, filename, kind, limit, file_id)

    def _store_upload(
        self,
        source: BinaryIO,
        filename: str,
        kind: str,
        limit: int | None,
        file_id: str | None = None,
    ) -> StoredFile:
        """Stream an upload to disk, validate it, and register its metadata.

        `kind` is:
          pdf           a readable PDF
          image         a readable image (JPG to PDF)
          video         a decodable video (Video to GIF)
          audio         anything with a decodable sound track: audio files, or a video's sound
          text          plain text in UTF-8, UTF-16 or cp1252 (TXT and CSV to PDF)
          zip           a ZIP archive that opens and holds at least one file (ZIP to PDF)
          damaged_pdf   claims to be a PDF but need not open — Repair's input,
                        which by definition fails the normal check
          any           taken as-is, with no size limit: one file out of a
                        folder for Folder to ZIP, which can be anything

        The entry is removed if validation fails, so no unusable file lingers.
        """
        if kind not in ("pdf", "image", "video", "audio", "text", "zip", "damaged_pdf", "any"):
            raise ValueError(f"Unknown upload kind: {kind}")

        file_id, entry_dir = self.workspace.create_entry(UPLOADS, file_id)
        clean_name = safe_filename(filename, fallback="upload")
        target = entry_dir / clean_name

        try:
            written = 0
            # secure_open creates the file owner-only from the outset.
            with self.workspace.secure_open(target) as sink:
                while chunk := source.read(CHUNK_SIZE):
                    written += len(chunk)
                    if limit is not None and written > limit:
                        raise ValidationError(
                            f"File exceeds the {limit // (1024 * 1024)} MB limit."
                        )
                    sink.write(chunk)

            details: dict[str, str] = {}
            if kind == "pdf":
                pdf_info = self.validator.inspect_pdf(target)
                page_count, encrypted = pdf_info.page_count, pdf_info.encrypted
            elif kind == "image":
                if image_service.is_heif(target):
                    target = image_service.heif_to_jpeg(target)
                    clean_name = target.name
                image = self.validator.inspect_image(target)
                page_count, encrypted = 0, False
                # Crop and Remove watermark bound their inputs to the frame, so
                # the page needs the size before it can draw its controls.
                details = {
                    "resolution": f"{image.width}x{image.height}",
                    "image_format": image.image_format,
                }
            elif kind == "video":
                video = self.validator.inspect_video(target)
                page_count, encrypted = 0, False
                details = {
                    "duration_seconds": f"{video.duration:.2f}",
                    "resolution": f"{video.width}x{video.height}",
                    "fps": f"{video.fps:.2f}",
                }
            elif kind == "audio":
                audio = self.validator.inspect_audio(target)
                page_count, encrypted = 0, False
                details = {
                    "duration_seconds": f"{audio.duration:.2f}",
                    "format": target.suffix.lstrip(".").upper() or "Audio",
                }
            elif kind == "text":
                content, encoding = decode_text(target)
                page_count, encrypted = 0, False
                details = {
                    "lines": str(len(content.splitlines()) or 1),
                    "encoding": encoding,
                }
            elif kind == "zip":
                archive = self.validator.inspect_zip(target)
                page_count, encrypted = 0, False
                details = {"files": str(archive.entry_count)}
            elif kind == "any":
                page_count, encrypted = 0, False
            else:
                # Signature only: the file is damaged, that is the whole point.
                if not self.validator.has_pdf_signature(target):
                    raise ValidationError("File is not a PDF.")
                page_count, encrypted = 0, False

            self.workspace.write_meta(
                entry_dir,
                {
                    "filename": clean_name,
                    "page_count": page_count,
                    "encrypted": encrypted,
                    "kind": kind,
                    "details": details,
                    "owner": current_owner.get(),
                },
            )
        except Exception:
            self.workspace.delete_entry(entry_dir)
            raise

        logger.info(
            "Upload stored",
            extra={
                "event": "upload.stored",
                "file_id": file_id,
                "file": file_label(clean_name),
                "bytes": written,
                "kind": kind,
                "page_count": page_count,
                "encrypted": encrypted,
            },
        )
        return StoredFile(
            file_id=file_id,
            filename=clean_name,
            path=target,
            page_count=page_count,
            encrypted=encrypted,
            kind=kind,
            details=details,
        )

    def get_upload(self, file_id: str) -> StoredFile:
        entry_dir = self.workspace.entry_path(UPLOADS, file_id)
        meta = self.workspace.read_meta(entry_dir) if entry_dir else None
        # Someone else's file reads exactly like a missing one: no existence leak.
        if entry_dir is None or meta is None or not _owned(meta):
            raise ValidationError("File not found or expired.")

        path = entry_dir / meta["filename"]
        if not path.is_file():
            raise ValidationError("File not found or expired.")

        return StoredFile(
            file_id=file_id,
            filename=meta["filename"],
            path=path,
            page_count=meta["page_count"],
            encrypted=meta["encrypted"],
            kind=meta.get("kind", "pdf"),
            details=meta.get("details", {}),
        )

    def create_result_slot(self, filename: str) -> tuple[str, Path]:
        """Reserve a result directory. Returns (result_id, output path)."""
        result_id, entry_dir = self.workspace.create_entry(RESULTS)
        return result_id, entry_dir / safe_filename(filename)

    def register_result(self, result_id: str, path: Path) -> StoredResult:
        entry_dir = self.workspace.entry_path(RESULTS, result_id)
        if entry_dir is None:
            raise ValidationError("Result not found or expired.")
        self.workspace.write_meta(
            entry_dir, {"filename": path.name, "owner": current_owner.get()}
        )
        return StoredResult(result_id=result_id, filename=path.name, path=path)

    def result_owner(self, result_id: str) -> str | None:
        """Who a result belongs to, for checking a signed download link."""
        entry_dir = self.workspace.entry_path(RESULTS, result_id, touch=False)
        meta = self.workspace.read_meta(entry_dir) if entry_dir else None
        if meta is None:
            raise ValidationError("Result not found or expired.")
        return meta.get("owner")

    def get_result(self, result_id: str) -> StoredResult:
        entry_dir = self.workspace.entry_path(RESULTS, result_id)
        meta = self.workspace.read_meta(entry_dir) if entry_dir else None
        if entry_dir is None or meta is None or not _owned(meta):
            raise ValidationError("Result not found or expired.")

        path = entry_dir / meta["filename"]
        if not path.is_file():
            raise ValidationError("Result not found or expired.")
        return StoredResult(result_id=result_id, filename=meta["filename"], path=path)

    def discard_result(self, result_id: str) -> None:
        entry_dir = self.workspace.entry_path(RESULTS, result_id)
        if entry_dir is not None:
            self.workspace.delete_entry(entry_dir)


file_service = FileService()
