"""Application layer between the API and the processors.

Every tool endpoint follows the same shape: reserve a result slot, run the
processor, register the result. This centralises that so an endpoint stays a
thin translation of HTTP to a processor call, and so a failed run can never
leave an orphaned result behind.
"""

from pathlib import Path

from app.processors.base import PDFProcessor
from app.schemas.common import ProcessResponse
from app.services.auth_service import download_token
from app.services.file_service import file_service
from app.services.validation_service import ValidationError


def resolve_inputs(file_ids: list[str], kind: str = "pdf") -> list[Path]:
    """Turn upload ids into paths, rejecting anything of the wrong kind."""
    paths = []
    for file_id in file_ids:
        stored = file_service.get_upload(file_id)
        if stored.kind != kind:
            raise ValidationError(
                f"'{stored.filename}' is not the right file type for this tool."
            )
        paths.append(stored.path)
    return paths


def run_tool(
    processor: PDFProcessor, output_filename: str, **kwargs
) -> ProcessResponse:
    result_id, output_path = file_service.create_result_slot(output_filename)

    try:
        result = processor.process(output_path, **kwargs)
    except Exception:
        file_service.discard_result(result_id)
        raise

    stored = file_service.register_result(result_id, result.output_path)
    return ProcessResponse(
        status="completed",
        result_id=stored.result_id,
        filename=stored.filename,
        page_count=result.page_count,
        file_count=result.file_count,
        details=result.details,
        download_token=download_token(stored.result_id),
        text=result.text,
        warnings=result.warnings,
        size_bytes=stored.path.stat().st_size,
    )
