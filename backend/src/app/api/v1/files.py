from typing import Literal

from fastapi import APIRouter, File, Query, UploadFile
from fastapi.responses import FileResponse

from app.schemas.common import FileUploadResponse
from app.services.file_service import StoredFile, file_service
from app.services.validation_service import ValidationError

router = APIRouter(prefix="/files", tags=["files"])

UPLOAD_KEY_PATTERN = r"^[0-9a-f-]{32,36}$"


def upload_response(stored: StoredFile) -> FileUploadResponse:
    return FileUploadResponse(
        file_id=stored.file_id,
        filename=stored.filename,
        page_count=stored.page_count,
        encrypted=stored.encrypted,
        kind=stored.kind,
        details=stored.details,
    )


@router.post("/upload", response_model=FileUploadResponse)
def upload_file(
    file: UploadFile = File(...),
    kind: Literal[
        "pdf", "image", "video", "audio", "text", "zip", "damaged_pdf", "any"
    ] = Query(
        default="pdf",
        description=(
            "What the upload is validated as. 'image' for JPG to PDF, "
            "'video' for Video to GIF; 'text' for TXT and CSV to PDF; 'zip' "
            "for ZIP to PDF; 'damaged_pdf' checks the signature "
            "only, for Repair PDF; 'any' takes the file unchecked and "
            "unlimited, for Folder to ZIP."
        ),
    ),
    upload_key: str | None = Query(
        default=None,
        pattern=UPLOAD_KEY_PATTERN,
        description=(
            "A random UUID the client picks per file. Sending the file again with "
            "the same key returns the stored copy instead of adding a second one."
        ),
    ),
) -> FileUploadResponse:
    stored = file_service.save_upload(
        file.file, file.filename or "document.pdf", kind=kind, upload_key=upload_key
    )
    return upload_response(stored)


@router.get("/{file_id}/content")
def upload_content(file_id: str) -> FileResponse:
    """Return an uploaded image, for previews of photos the browser cannot open (HEIC)."""
    stored = file_service.get_upload(file_id)
    if stored.kind != "image":
        raise ValidationError("File not found or expired.")
    return FileResponse(stored.path, headers={"Cache-Control": "private, no-store"})
