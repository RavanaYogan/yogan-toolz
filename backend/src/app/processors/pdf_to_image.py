"""PDF to JPG. Libraries: pypdfium2 (PDFium) renders, Pillow encodes.

Renders each selected page to a raster image at the requested DPI. A single page
comes back as one image; several pages come back zipped.
"""

import io
import logging
import math
import threading
import zipfile
from pathlib import Path

import pypdfium2 as pdfium

from app.processors.base import Outcome, PDFProcessor
from app.services.image_service import MAX_OUTPUT_PIXELS
from app.services.page_selection import parse_page_selection
from app.services.validation_service import ValidationError

logger = logging.getLogger(__name__)

FORMATS = {
    "jpg": ("JPEG", ".jpg"),
    "png": ("PNG", ".png"),
    "webp": ("WEBP", ".webp"),
}
DPI_CHOICES = (72, 150, 300)
QUALITY_RANGE = (1, 100)
#: Rendering is memory-hungry: a 300 DPI A4 page is ~8.7 million pixels.
MAX_PAGES = 200
#: All pages of one run together: 200 A4 pages at 300 DPI fit.
MAX_TOTAL_PIXELS = 2_000_000_000
#: The longest side a JPEG can have.
MAX_SIDE_PIXELS = 65_500
#: PDFium is not thread-safe, and sync endpoints run on a thread pool.
_PDFIUM_LOCK = threading.Lock()


def check_page_pixels(page: pdfium.PdfPage, page_number: int, dpi: int) -> int:
    """The pixels a page takes at `dpi`. Refuses one so large that rendering it could use up the memory."""
    # Rounded up like PDFium does, so a page thinner than a pixel still counts as one wide.
    width, height = (math.ceil(side * dpi / 72) for side in page.get_size())
    if width * height > MAX_OUTPUT_PIXELS or max(width, height) > MAX_SIDE_PIXELS:
        raise ValidationError(
            f"Page {page_number} is too large: it would be {width:,} x {height:,} pixels at {dpi} DPI. "
            f"The limit is {MAX_OUTPUT_PIXELS // 1_000_000} megapixels."
        )
    return width * height


class PDFToImageProcessor(PDFProcessor):
    name = "pdf_to_image"

    def _run(
        self,
        output_path: Path,
        *,
        input_path: Path,
        image_format: str = "jpg",
        dpi: int = 150,
        quality: int = 85,
        pages: str | None = None,
    ) -> Outcome:
        self._validate_options(image_format, dpi, quality)
        pil_format, suffix = FORMATS[image_format]

        with _PDFIUM_LOCK:
            try:
                doc = pdfium.PdfDocument(input_path)
            except pdfium.PdfiumError as exc:
                if "password" in str(exc).lower():
                    raise ValidationError(
                        "This PDF is password protected. Unlock it before converting."
                    ) from exc
                raise ValidationError("This PDF could not be read.") from exc
            try:
                indices = self._select_pages(doc, pages, dpi)
                if len(indices) == 1:
                    output_path.write_bytes(self._render(doc, indices[0], dpi, pil_format, quality))
                else:
                    # Written page by page, so only one page is in memory at a time.
                    with zipfile.ZipFile(output_path, "w", zipfile.ZIP_DEFLATED) as archive:
                        for index in indices:
                            archive.writestr(
                                f"{input_path.stem}_{index + 1:03d}{suffix}",
                                self._render(doc, index, dpi, pil_format, quality),
                            )
            finally:
                doc.close()

        return Outcome(
            expected_files=len(indices) if len(indices) > 1 else None,
            details={"Format": image_format.upper(), "DPI": dpi},
        )

    def _validate_options(self, image_format: str, dpi: int, quality: int) -> None:
        if image_format not in FORMATS:
            raise ValidationError(
                f"Unknown image format. Use one of: {', '.join(FORMATS)}."
            )
        if not 20 <= dpi <= 600:
            raise ValidationError("DPI must be between 20 and 600.")
        low, high = QUALITY_RANGE
        if not low <= quality <= high:
            raise ValidationError(f"Quality must be between {low} and {high}.")

    def _select_pages(self, doc: pdfium.PdfDocument, pages: str | None, dpi: int) -> list[int]:
        """Indexes of the selected pages, in order, once all of them fit the limits."""
        page_count = len(doc)
        indices = (
            parse_page_selection(pages, page_count)
            if pages
            else list(range(page_count))
        )
        if len(indices) > MAX_PAGES:
            raise ValidationError(
                f"Converting {len(indices)} pages at once is too many. "
                f"The limit is {MAX_PAGES}."
            )
        total_pixels = 0
        for index in indices:
            page = doc[index]
            try:
                total_pixels += check_page_pixels(page, index + 1, dpi)
            finally:
                page.close()
        if total_pixels > MAX_TOTAL_PIXELS:
            raise ValidationError(
                f"These pages are too much for one run at {dpi} DPI. "
                "Choose a lower DPI or fewer pages."
            )
        return indices

    def _render(
        self, doc: pdfium.PdfDocument, index: int, dpi: int, pil_format: str, quality: int
    ) -> bytes:
        page = doc[index]
        try:
            # PDFium applies the page's own /Rotate, so pages come out as viewed.
            bitmap = page.render(scale=dpi / 72)
            with bitmap.to_pil() as rendered, rendered.convert("RGB") as image:
                buffer = io.BytesIO()
                if pil_format == "PNG":
                    # PNG is lossless; quality would be meaningless here.
                    image.save(buffer, pil_format, optimize=True)
                else:
                    image.save(buffer, pil_format, quality=quality)
                return buffer.getvalue()
        finally:
            page.close()


pdf_to_image_processor = PDFToImageProcessor()
