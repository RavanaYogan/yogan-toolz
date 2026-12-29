import logging

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import FileResponse

from app.config import settings
from app.logging_config import file_label
from app.services.auth_service import (
    SIGN_IN_REQUIRED,
    AccessDenied,
    SeatExpired,
    bearer_owner,
    current_owner,
    verify_download_token,
)
from app.services.file_service import file_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/results", tags=["results"])

MEDIA_TYPES = {
    ".pdf": "application/pdf",
    ".zip": "application/zip",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".tiff": "image/tiff",
    ".bmp": "image/bmp",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime",
    ".mkv": "video/x-matroska",
    ".avi": "video/x-msvideo",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".aac": "audio/aac",
}


def _authorize_download(request: Request, result_id: str, token: str | None) -> None:
    """Hosted mode: accept the owner's bearer token or a valid signed link.

    Not the shared router dependency: a browser following a download link or
    loading a preview cannot send an Authorization header.
    """
    try:
        owner = bearer_owner(request)
    except AccessDenied as denied:
        raise HTTPException(status_code=403, detail=denied.detail) from denied
    except SeatExpired:
        owner = None
    if owner is None and token:
        result_owner = file_service.result_owner(result_id)
        if verify_download_token(result_id, result_owner, token):
            owner = result_owner
    if owner is None:
        raise HTTPException(
            status_code=401,
            detail=SIGN_IN_REQUIRED,
            headers={"WWW-Authenticate": "Bearer"},
        )
    current_owner.set(owner)


@router.get("/{result_id}/download")
def download_result(
    request: Request,
    result_id: str,
    preview: bool = Query(
        default=False,
        description=(
            "Set by the UI when it renders a result inline. Recorded as a "
            "preview rather than a download, so the audit trail is not filled "
            "with downloads the user never asked for."
        ),
    ),
    token: str | None = Query(
        default=None,
        description="Hosted mode: the signed download_token from the tool response.",
    ),
) -> FileResponse:
    if settings.auth_required:
        _authorize_download(request, result_id, token)
    else:
        current_owner.set(None)
    result = file_service.get_result(result_id)

    # The moment data leaves the app. Worth an audit record of its own.
    logger.info(
        "Result previewed" if preview else "Result downloaded",
        extra={
            "event": "result.previewed" if preview else "result.downloaded",
            "result_id": result_id,
            "file": file_label(result.filename),
            "bytes": result.path.stat().st_size,
        },
    )
    return FileResponse(
        path=result.path,
        media_type=MEDIA_TYPES.get(result.path.suffix, "application/octet-stream"),
        filename=result.filename,
    )
