"""Multipart uploads of large videos, sent by the browser straight to R2."""

from typing import Annotated, Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.api.v1.files import UPLOAD_KEY_PATTERN, upload_response
from app.schemas.common import FileUploadResponse
from app.services.large_upload_service import LargeUpload, large_upload_service

router = APIRouter(prefix="/large-uploads", tags=["files"])

UploadId = Annotated[str, Field(pattern=r"^[0-9a-f]{32}$")]


class CreateLargeUploadRequest(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    size: int = Field(gt=0)
    #: The tool's slug: each may have its own limit.
    tool: str = Field(max_length=64)
    #: Random per file. The same key resumes the same upload.
    upload_key: str = Field(pattern=UPLOAD_KEY_PATTERN)


class PartUrlsRequest(BaseModel):
    part_numbers: list[Annotated[int, Field(ge=1, le=10_000)]] = Field(min_length=1, max_length=32)


class PartUrlsResponse(BaseModel):
    urls: dict[int, str]


class LargeUploadResponse(BaseModel):
    upload_id: str
    state: Literal["uploading", "fetching", "ready", "failed"]
    part_bytes: int
    part_count: int
    uploaded_parts: list[int]
    #: While "fetching": how much this server has copied from storage.
    percent: int
    error: str | None
    retryable: bool
    file: FileUploadResponse | None


def _response(upload: LargeUpload) -> LargeUploadResponse:
    return LargeUploadResponse(
        upload_id=upload.upload_id,
        state=upload.state,
        part_bytes=upload.part_bytes,
        part_count=upload.part_count,
        uploaded_parts=upload.uploaded_parts,
        percent=upload.percent,
        error=upload.error,
        retryable=upload.retryable,
        file=upload_response(upload.file) if upload.file else None,
    )


@router.post("", response_model=LargeUploadResponse)
def create_large_upload(request: CreateLargeUploadRequest) -> LargeUploadResponse:
    return _response(
        large_upload_service.create(
            request.filename, request.size, request.tool, request.upload_key
        )
    )


@router.post("/{upload_id}/parts", response_model=PartUrlsResponse)
def sign_parts(upload_id: UploadId, request: PartUrlsRequest) -> PartUrlsResponse:
    return PartUrlsResponse(urls=large_upload_service.part_urls(upload_id, request.part_numbers))


@router.post("/{upload_id}/complete", response_model=LargeUploadResponse)
def complete_large_upload(upload_id: UploadId) -> LargeUploadResponse:
    return _response(large_upload_service.complete(upload_id))


@router.get("/{upload_id}", response_model=LargeUploadResponse)
def large_upload_status(upload_id: UploadId) -> LargeUploadResponse:
    return _response(large_upload_service.status(upload_id))


@router.post("/{upload_id}/abort", status_code=204)
def abort_large_upload(upload_id: UploadId) -> None:
    large_upload_service.abort(upload_id)
