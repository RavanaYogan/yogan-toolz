from typing import Any

from pydantic import BaseModel


class FileUploadResponse(BaseModel):
    file_id: str
    filename: str
    page_count: int
    encrypted: bool
    kind: str = "pdf"
    #: Display facts about the upload, e.g. a video's duration and resolution.
    details: dict[str, str] = {}


class ProcessResponse(BaseModel):
    status: str
    result_id: str
    filename: str
    #: Set for single-PDF outputs.
    page_count: int | None = None
    #: Set for ZIP outputs.
    file_count: int | None = None
    #: Tool-specific facts, e.g. compression sizes.
    details: dict[str, Any] = {}
    #: Hosted mode only: signs the download link, which cannot carry a header.
    download_token: str | None = None
    #: Text read from the file as Markdown, for tools that extract it (OCR PDF).
    text: str | None = None
    #: What the tool could not do although it succeeded, e.g. words Redact PDF did not find.
    warnings: list[str] = []
    #: Size of the result, so the site can fetch it in pieces without asking first.
    size_bytes: int | None = None


class ErrorResponse(BaseModel):
    detail: str
