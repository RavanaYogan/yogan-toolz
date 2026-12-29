"""Redact PDF. Libraries: pypdfium2 (PDFium) finds and renders, Pillow blacks out, pypdf joins.

Real redaction, not a black box drawn on top: every page with something to hide
is rendered to an image, the areas are filled black in the pixels, and the page
is replaced by that image. The hidden text is gone from the file, not covered.
Other pages are copied untouched. Document info, bookmarks and form fields are
dropped, since they can repeat what was redacted.

Areas come from boxes the user drew (fractions of the page as it is seen, top-left
origin) and from every match of the words or phrases they typed.
"""

import io
import logging
import math
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path

import pypdfium2 as pdfium
from PIL import ImageDraw
from pypdf import PdfReader, PdfWriter

from app.processors.base import Outcome, PDFProcessor
from app.processors.pdf_to_image import _PDFIUM_LOCK, MAX_SIDE_PIXELS, check_page_pixels
from app.services.image_service import MAX_OUTPUT_PIXELS
from app.services.overlay_service import open_readable
from app.services.validation_service import ValidationError

logger = logging.getLogger(__name__)

RENDER_DPI = 200
JPEG_QUALITY = 88
MAX_BOXES = 1000
MAX_TERMS = 50
MAX_TERM_LENGTH = 200
#: Redacted pages are rendered, so a huge selection would take minutes.
MAX_REDACTED_PAGES = 300
#: All rendered pages stay in memory until the end: 300 A4 pages fit. More get a lower resolution.
MAX_TOTAL_PIXELS = 1_200_000_000
#: Extra margin around every area, as a share of the page, so no anti-aliased
#: edge of a glyph survives.
PADDING = 0.002
#: Page numbers spelled out in a warning; the rest are only counted.
MAX_LISTED_PAGES = 10


@dataclass(frozen=True)
class Box:
    """An area to black out: a 1-based page and fractions of the seen page."""

    page: int
    x: float
    y: float
    width: float
    height: float


def _to_seen(
    left: float, bottom: float, right: float, top: float, cropbox: tuple, rotation: int
) -> tuple[float, float, float, float]:
    """Map a PDF-space rectangle to (x, y, width, height) fractions of the page as seen."""
    box_left, box_bottom, box_right, box_top = cropbox
    width, height = box_right - box_left, box_top - box_bottom
    corners = []
    for point_x, point_y in ((left, top), (right, bottom)):
        unrotated_x = (point_x - box_left) / width
        unrotated_y = (box_top - point_y) / height
        if rotation == 90:
            seen = (1 - unrotated_y, unrotated_x)
        elif rotation == 180:
            seen = (1 - unrotated_x, 1 - unrotated_y)
        elif rotation == 270:
            seen = (unrotated_y, 1 - unrotated_x)
        else:
            seen = (unrotated_x, unrotated_y)
        corners.append(seen)
    xs = [corner[0] for corner in corners]
    ys = [corner[1] for corner in corners]
    return min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys)


def find_terms(page: pdfium.PdfPage, terms: list[str], match_case: bool) -> dict[str, list[tuple]]:
    """Every match on the page by term, as seen-page fraction rectangles. Terms not found are left out."""
    # The box that is rendered. Only this one is also right when a page inherits its size.
    cropbox = page.get_bbox()
    rotation = page.get_rotation() % 360
    textpage = page.get_textpage()
    areas = defaultdict(list)
    try:
        for term in terms:
            searcher = textpage.search(term, match_case=match_case)
            while occurrence := searcher.get_next():
                index, count = occurrence
                for rect_index in range(textpage.count_rects(index, count)):
                    areas[term].append(_to_seen(*textpage.get_rect(rect_index), cropbox, rotation))
            searcher.close()
    finally:
        textpage.close()
    return dict(areas)


def _is_unsearchable(page: pdfium.PdfPage) -> bool:
    """True for a page that shows something but holds no text, such as a scan. A blank page is not one."""
    textpage = page.get_textpage()
    try:
        has_text = bool(textpage.get_text_range().strip())
    finally:
        textpage.close()
    return not has_text and next(page.get_objects(max_depth=1), None) is not None


def _unsearchable_warning(page_numbers: list[int]) -> str:
    """Tell the user which pages the word search could not read, and what to do instead."""
    listed = ", ".join(str(number) for number in page_numbers[:MAX_LISTED_PAGES])
    if len(page_numbers) > MAX_LISTED_PAGES:
        listed += f" and {len(page_numbers) - MAX_LISTED_PAGES} more"
    label, them = ("Page", "it") if len(page_numbers) == 1 else ("Pages", "them")
    return (
        f"Word search can't read pictures of text, such as scans. {label} without readable text: "
        f"{listed}. Draw boxes over what to hide on {them}."
    )


def _fitting_dpi(page: pdfium.PdfPage, max_pixels: int) -> int:
    """RENDER_DPI, or less for a page so large that it would not fit the limit, such as a poster or a photo."""
    width, height = page.get_size()
    largest_dpi = 72 * min(
        math.sqrt(max_pixels / (width * height)), MAX_SIDE_PIXELS / max(width, height)
    )
    # Half a step below the limit leaves room for sides that are rounded up.
    return min(RENDER_DPI, max(1, int(largest_dpi - 0.5)))


def _render_redacted(page: pdfium.PdfPage, areas: list[tuple], dpi: int) -> bytes:
    """Render a page, fill the areas black, and return it as a one-page PDF."""
    bitmap = page.render(scale=dpi / 72)
    image = bitmap.to_pil().convert("RGB")
    bitmap.close()
    draw = ImageDraw.Draw(image)
    for x, y, width, height in areas:
        draw.rectangle(
            [
                (x - PADDING) * image.width,
                (y - PADDING) * image.height,
                (x + width + PADDING) * image.width,
                (y + height + PADDING) * image.height,
            ],
            fill="black",
        )
    buffer = io.BytesIO()
    image.save(buffer, "PDF", resolution=float(dpi), quality=JPEG_QUALITY)
    image.close()
    return buffer.getvalue()


class RedactPDFProcessor(PDFProcessor):
    name = "redact_pdf"

    def _run(
        self,
        output_path: Path,
        *,
        input_path: Path,
        boxes: list[Box] | None = None,
        terms: list[str] | None = None,
        match_case: bool = False,
    ) -> Outcome:
        boxes = boxes or []
        terms = list(dict.fromkeys(term.strip() for term in terms or [] if term.strip()))
        if not boxes and not terms:
            raise ValidationError("Draw a box or enter a word to redact.")
        if len(boxes) > MAX_BOXES:
            raise ValidationError(f"Redact PDF takes at most {MAX_BOXES} boxes.")
        if len(terms) > MAX_TERMS or any(len(term) > MAX_TERM_LENGTH for term in terms):
            raise ValidationError(
                f"Enter at most {MAX_TERMS} words or phrases, "
                f"each up to {MAX_TERM_LENGTH} characters."
            )

        reader = open_readable(input_path, "redacting")
        page_count = len(reader.pages)
        areas: dict[int, list[tuple]] = defaultdict(list)
        for box in boxes:
            if not 1 <= box.page <= page_count:
                raise ValidationError(
                    f"Page {box.page} does not exist. The PDF has {page_count} pages."
                )
            areas[box.page - 1].append((box.x, box.y, box.width, box.height))

        with _PDFIUM_LOCK:
            try:
                document = pdfium.PdfDocument(input_path)
            except pdfium.PdfiumError as exc:
                raise ValidationError("This PDF could not be read.") from exc
        try:
            match_count = 0
            found_terms: set[str] = set()
            unsearchable_pages = []
            if terms:
                for index in range(page_count):
                    with _PDFIUM_LOCK:
                        page = document[index]
                        try:
                            matches = find_terms(page, terms, match_case)
                            if not matches and _is_unsearchable(page):
                                unsearchable_pages.append(index + 1)
                        finally:
                            page.close()
                    found_terms.update(matches)
                    for term_areas in matches.values():
                        match_count += len(term_areas)
                        areas[index].extend(term_areas)

            redacted_indices = sorted(index for index, page_areas in areas.items() if page_areas)
            if not redacted_indices:
                message = "None of the words were found in the PDF."
                if unsearchable_pages:
                    message += " " + _unsearchable_warning(unsearchable_pages)
                raise ValidationError(message)
            if len(redacted_indices) > MAX_REDACTED_PAGES:
                raise ValidationError(f"Redact PDF can redact at most {MAX_REDACTED_PAGES} pages.")

            page_dpi = self._choose_dpi(document, redacted_indices)
            replacements = {}
            for index in redacted_indices:
                # The lock is taken per page so a long run never blocks other PDFium work.
                with _PDFIUM_LOCK:
                    page = document[index]
                    try:
                        replacements[index] = _render_redacted(page, areas[index], page_dpi[index])
                    finally:
                        page.close()
        finally:
            with _PDFIUM_LOCK:
                document.close()

        writer = PdfWriter()
        for index, page in enumerate(reader.pages):
            if index in replacements:
                writer.add_page(PdfReader(io.BytesIO(replacements[index])).pages[0])
            else:
                writer.add_page(page)
        with output_path.open("wb") as sink:
            writer.write(sink)

        logger.info(
            "PDF redacted",
            extra={
                "event": "redact.succeeded",
                "operation": self.name,
                "pages": len(redacted_indices),
                "areas": sum(len(areas[index]) for index in redacted_indices),
            },
        )
        details = {
            "Redacted pages": len(redacted_indices),
            "Areas blacked out": sum(len(areas[index]) for index in redacted_indices),
        }
        if terms:
            details["Word matches"] = match_count
        warnings = []
        if missing_terms := [term for term in terms if term not in found_terms]:
            quoted_terms = ", ".join(f'"{term}"' for term in missing_terms)
            warnings.append(f"Not found, so not hidden by the word search: {quoted_terms}.")
        if unsearchable_pages:
            warnings.append(_unsearchable_warning(unsearchable_pages))
        return Outcome(expected_pages=page_count, details=details, warnings=warnings)

    def _choose_dpi(self, document: pdfium.PdfDocument, indices: list[int]) -> dict[int, int]:
        """The DPI to render each page at, lowered until all of them together fit the limit."""
        fair_share = min(MAX_OUTPUT_PIXELS, MAX_TOTAL_PIXELS // len(indices))
        for max_pixels in (MAX_OUTPUT_PIXELS, fair_share):
            page_dpi = {}
            total_pixels = 0
            for index in indices:
                with _PDFIUM_LOCK:
                    page = document[index]
                    try:
                        page_dpi[index] = _fitting_dpi(page, max_pixels)
                        total_pixels += check_page_pixels(page, index + 1, page_dpi[index])
                    finally:
                        page.close()
            if total_pixels <= MAX_TOTAL_PIXELS:
                return page_dpi
        raise ValidationError(
            "These pages are too large to redact in one run. Redact fewer pages at a time."
        )


redact_pdf_processor = RedactPDFProcessor()
