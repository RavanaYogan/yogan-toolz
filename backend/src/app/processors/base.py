"""Shared processing contract.

Subclasses implement `_run` only: input -> process -> save output. The base wraps
every operation with structured logging and mandatory output validation, so no
processor can report success on a file it has not proven readable.

The output suffix picks the validator: `.zip` is checked as an archive, `.pdf`
as a PDF, `.pptx` as a presentation, and anything else as an image. Whatever a
processor writes, something reopens it before the user is told it worked.

Every run emits an audit record — tool.started, then tool.completed or
tool.failed — carrying the operation, outcome and duration. Never a password:
processors take passwords as arguments and none of them reach a logger.
"""

import logging
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field, replace
from pathlib import Path
from typing import Any

from app.logging_config import file_label
from app.services.validation_service import validation_service

logger = logging.getLogger(__name__)

VIDEO_SUFFIXES = {".mp4", ".webm", ".mov", ".mkv", ".avi"}
AUDIO_SUFFIXES = {".mp3", ".wav", ".m4a", ".aac"}


@dataclass(frozen=True)
class Outcome:
    """What `_run` promises about the file it just wrote."""

    #: Page count the output PDF (or slide count the presentation) must have. None skips the check.
    expected_pages: int | None = None
    #: Entry count the output ZIP must have. None skips the check.
    expected_files: int | None = None
    #: True when the output is meant to be encrypted, as for Protect PDF.
    expect_encrypted: bool = False
    #: Tool-specific facts for the API response (e.g. compression sizes).
    details: dict[str, Any] = field(default_factory=dict)
    #: Text the tool read from the file, as Markdown, e.g. OCR PDF's recognised text.
    text: str | None = None
    #: What the tool could not do although it succeeded, for the user to act on.
    warnings: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class ProcessorResult:
    output_path: Path
    page_count: int | None = None
    file_count: int | None = None
    details: dict[str, Any] = field(default_factory=dict)
    text: str | None = None
    warnings: list[str] = field(default_factory=list)


class PDFProcessor(ABC):
    #: Operation name used in log records.
    name: str

    @abstractmethod
    def _run(self, output_path: Path, **kwargs) -> Outcome:
        """Write the processed file to `output_path` and describe it."""

    def process(self, output_path: Path, **kwargs) -> ProcessorResult:
        started = time.monotonic()
        logger.info(
            "Starting %s",
            self.name,
            extra={"event": "tool.started", "operation": self.name},
        )
        try:
            outcome = self._run(output_path, **kwargs)

            if output_path.suffix == ".zip":
                archive = validation_service.validate_archive_output(
                    output_path, outcome.expected_files
                )
                result = ProcessorResult(
                    output_path=output_path,
                    file_count=archive.file_count,
                    details=outcome.details,
                )
            elif output_path.suffix == ".pdf":
                info = validation_service.validate_output(
                    output_path,
                    outcome.expected_pages,
                    expect_encrypted=outcome.expect_encrypted,
                )
                result = ProcessorResult(
                    output_path=output_path,
                    page_count=info.page_count,
                    details=outcome.details,
                )
            elif output_path.suffix == ".pptx":
                presentation = validation_service.validate_presentation_output(
                    output_path, outcome.expected_pages
                )
                result = ProcessorResult(
                    output_path=output_path,
                    page_count=presentation.slide_count,
                    details=outcome.details,
                )
            elif output_path.suffix in VIDEO_SUFFIXES:
                validation_service.validate_video_output(output_path)
                result = ProcessorResult(
                    output_path=output_path, details=outcome.details
                )
            elif output_path.suffix in AUDIO_SUFFIXES:
                validation_service.validate_audio_output(output_path)
                result = ProcessorResult(
                    output_path=output_path, details=outcome.details
                )
            else:
                validation_service.validate_image_output(output_path)
                result = ProcessorResult(
                    output_path=output_path, details=outcome.details
                )
            if outcome.text is not None:
                result = replace(result, text=outcome.text)
            if outcome.warnings:
                result = replace(result, warnings=outcome.warnings)
        except Exception as exc:
            logger.exception(
                "%s failed",
                self.name,
                extra={
                    "event": "tool.failed",
                    "operation": self.name,
                    "duration_ms": round((time.monotonic() - started) * 1000),
                    "reason": type(exc).__name__,
                },
            )
            raise

        logger.info(
            "%s completed",
            self.name,
            extra={
                "event": "tool.completed",
                "operation": self.name,
                "output_file": file_label(output_path.name),
                "output_bytes": output_path.stat().st_size,
                "page_count": result.page_count,
                "file_count": result.file_count,
                "duration_ms": round((time.monotonic() - started) * 1000),
            },
        )
        return result
