from pathlib import Path

import pypdfium2 as pdfium
import pytest
from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfWriter
from reportlab.pdfgen.canvas import Canvas


def _page_texts(path: Path) -> list[str]:
    """Extract each page's text with PDFium, which reads text at any angle."""
    document = pdfium.PdfDocument(path)
    try:
        texts = []
        for page in document:
            text_page = page.get_textpage()
            texts.append(text_page.get_text_range())
            text_page.close()
            page.close()
        return texts
    finally:
        document.close()


@pytest.fixture
def make_pdf(tmp_path: Path):
    """Build a real PDF with `pages` blank pages. Returns its path."""

    def _make(name: str, pages: int = 1, password: str | None = None) -> Path:
        writer = PdfWriter()
        for _ in range(pages):
            writer.add_blank_page(width=595, height=842)
        if password:
            writer.encrypt(password)
        path = tmp_path / name
        with path.open("wb") as sink:
            writer.write(sink)
        return path

    return _make


@pytest.fixture
def make_labelled_pdf(tmp_path: Path):
    """Build a PDF whose pages each carry their own number as text.

    Lets tests assert real page *order*, which blank pages cannot show.
    """

    def _make(name: str, pages: int = 3) -> Path:
        path = tmp_path / name
        canvas = Canvas(str(path), pagesize=(595, 842))
        for number in range(1, pages + 1):
            canvas.setFont("Helvetica", 36)
            canvas.drawString(72, 842 - 72, f"PAGE {number}")
            canvas.showPage()
        canvas.save()
        return path

    return _make


@pytest.fixture
def read_labels():
    """Read back the PAGE labels in document order."""

    def _read(path: Path) -> list[str]:
        return [text.strip() for text in _page_texts(path)]

    return _read


@pytest.fixture
def page_texts():
    """Read back every page's extracted text, in document order."""
    return _page_texts


@pytest.fixture
def make_scan_pdf(tmp_path: Path):
    """Build a PDF whose pages are A4 images at 150 DPI with no text layer, like a scan."""

    def _make(name: str, pages: int = 1, text: str = "SCANNED DOCUMENT") -> Path:
        try:
            font = ImageFont.truetype(
                "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 96
            )
        except OSError:  # pragma: no cover - depends on host fonts
            font = ImageFont.load_default()

        images = []
        for _ in range(pages):
            image = Image.new("RGB", (1240, 1754), "white")
            draw = ImageDraw.Draw(image)
            draw.text((120, 200), text, fill="black", font=font)
            images.append(image)

        path = tmp_path / name
        images[0].save(
            path, "PDF", resolution=150, quality=95, save_all=True, append_images=images[1:]
        )
        for image in images:
            image.close()
        return path

    return _make


@pytest.fixture
def make_image(tmp_path: Path):
    """Build a real image file with some structure (not flat colour)."""

    def _make(name: str, size: tuple[int, int] = (1200, 1600)) -> Path:
        from PIL import Image, ImageDraw

        image = Image.new("RGB", size, "white")
        draw = ImageDraw.Draw(image)
        draw.rectangle([50, 50, size[0] - 50, size[1] - 50], outline="black", width=6)
        draw.text((100, 100), "IMAGE", fill="black")
        path = tmp_path / name
        image.save(path, quality=95)
        image.close()
        return path

    return _make


@pytest.fixture
def make_photo(tmp_path: Path):
    """Build a photo-like image: a subject on a flat backdrop, plus noise.

    The image tools need structure to act on. A flat fill would let a broken
    crop, denoise or background cut pass unnoticed, so this draws a distinct
    centred subject over a uniform background and sprinkles pixel noise on top.
    """

    def _make(
        name: str = "photo.png",
        size: tuple[int, int] = (240, 180),
        background: tuple[int, int, int] = (255, 255, 255),
        noise: int = 0,
        alpha: bool = False,
    ) -> Path:
        import numpy as np
        from PIL import Image, ImageDraw

        image = Image.new("RGB", size, background)
        draw = ImageDraw.Draw(image)
        width, height = size
        draw.ellipse(
            [width // 4, height // 4, width * 3 // 4, height * 3 // 4],
            fill=(200, 30, 40),
        )
        draw.rectangle(
            [width // 3, height // 3, width // 2, height // 2], fill=(20, 90, 200)
        )

        if noise:
            rng = np.random.default_rng(1234)
            grain = rng.integers(-noise, noise + 1, (height, width, 3))
            array = np.clip(np.asarray(image).astype(int) + grain, 0, 255)
            replacement = Image.fromarray(array.astype("uint8"), "RGB")
            image.close()
            image = replacement

        if alpha:
            with_alpha = image.convert("RGBA")
            image.close()
            image = with_alpha

        path = tmp_path / name
        image.save(path)
        image.close()
        return path

    return _make


@pytest.fixture
def make_video(tmp_path: Path):
    """Build a real, decodable video with moving content.

    Uses the ffmpeg binary that ships with imageio-ffmpeg, so this needs no
    system package. Moving content matters: a still clip would let a broken
    palette or frame-rate change pass unnoticed.
    """

    def _make(
        name: str = "clip.mp4",
        seconds: float = 2.0,
        size: str = "320x240",
        fps: int = 24,
        audio: bool = False,
    ) -> Path:
        import subprocess

        import imageio_ffmpeg

        path = tmp_path / name
        command = [
            imageio_ffmpeg.get_ffmpeg_exe(),
            "-nostdin",
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            f"testsrc2=size={size}:rate={fps}:duration={seconds}",
        ]
        if audio:
            # A tone, not silence: a silent track would let a broken audio
            # filter pass unnoticed.
            command += [
                "-f",
                "lavfi",
                "-i",
                f"sine=frequency=440:duration={seconds}",
                "-c:a",
                "aac",
                "-shortest",
            ]
        command += ["-pix_fmt", "yuv420p", "-c:v", "mpeg4", str(path)]
        subprocess.run(command, check=True, capture_output=True)
        return path

    return _make


@pytest.fixture
def make_audio(tmp_path: Path):
    """Build a real audio file holding a tone, encoded by the suffix of `name`."""

    def _make(name: str = "tone.mp3", seconds: float = 4.0, frequency: int = 440) -> Path:
        import subprocess

        import imageio_ffmpeg

        path = tmp_path / name
        command = [
            imageio_ffmpeg.get_ffmpeg_exe(),
            "-nostdin",
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            f"sine=frequency={frequency}:duration={seconds}",
            "-ac",
            "2",
            str(path),
        ]
        subprocess.run(command, check=True, capture_output=True)
        return path

    return _make


@pytest.fixture(autouse=True)
def _isolate_audit_log(tmp_path_factory, monkeypatch):
    """Keep tests out of the real audit trail.

    Spinning up the app via TestClient runs the lifespan, which calls
    configure_logging and opens the audit file handler. Without this, every API
    test would append fake operations to the operator's production audit log at
    ~/.local/share/yogan-toolz/audit.log.
    """
    from app.config import settings

    audit = tmp_path_factory.mktemp("audit") / "audit.log"
    monkeypatch.setattr(settings, "audit_log_file", audit)


@pytest.fixture(autouse=True)
def _isolate_people(tmp_path_factory, monkeypatch):
    """Keep tests out of the real people list, and start each one with an empty list."""
    from app.config import settings
    from app.services.people_service import people_registry

    monkeypatch.setattr(settings, "people_file", tmp_path_factory.mktemp("people") / "people.json")
    people_registry.reset()
    yield
    people_registry.reset()


@pytest.fixture
def workspace(tmp_path: Path, monkeypatch):
    """Point every service at an isolated workspace root."""
    from app.config import settings
    from app.services import file_service as file_service_module
    from app.services.workspace_service import WorkspaceService

    root = tmp_path / "workspace"
    monkeypatch.setattr(settings, "workspace_root", root)

    service = WorkspaceService(root=root)
    monkeypatch.setattr(file_service_module.file_service, "workspace", service)
    return service
