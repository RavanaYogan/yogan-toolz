"""Sign PDF, PDF Form Filler, Redact PDF, HTML and EPUB to PDF, Share PDF."""

import base64
import builtins
import io
import json
import time
import zipfile
from pathlib import Path

import pypdfium2 as pdfium
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageFile
from pypdf import PdfReader
from reportlab.pdfgen.canvas import Canvas

from app.config import settings
from app.main import app
from app.processors.epub_to_pdf import epub_to_pdf_processor
from app.processors.fill_form import fill_form_processor
from app.processors.html_to_pdf import html_to_pdf_processor
from app.processors.redact_pdf import Box, redact_pdf_processor
from app.processors.sign_pdf import Placement, sign_pdf_processor
from app.services import auth_service, html_render_service, share_service as share_module
from app.services.form_service import list_fields
from app.services.validation_service import ValidationError

from tests.test_hosted_auth import JWT_SECRET, SUPABASE_URL, _auth



def _pango_available() -> bool:
    try:
        html_render_service.load_weasyprint()
    except ValidationError:
        return False
    return True


#: HTML and EPUB to PDF need the system Pango library; skip them where it is missing.
needs_pango = pytest.mark.skipif(not _pango_available(), reason="Pango is not installed")
@pytest.fixture
def client(workspace, monkeypatch):
    monkeypatch.setattr(share_module.share_service, "workspace", workspace)
    with TestClient(app) as test_client:
        yield test_client


def _text_pdf(path: Path, pages: list[str]) -> Path:
    canvas = Canvas(str(path), pagesize=(595, 842))
    for text in pages:
        canvas.setFont("Helvetica", 18)
        canvas.drawString(72, 740, text)
        canvas.showPage()
    canvas.save()
    return path


def _form_pdf(path: Path) -> Path:
    canvas = Canvas(str(path), pagesize=(595, 842))
    form = canvas.acroForm
    form.textfield(name="full_name", x=72, y=700, width=300, height=24, maxlen=40)
    form.checkbox(name="agree", x=72, y=650, size=18)
    form.radio(name="colour", value="red", x=72, y=600, selected=False)
    form.radio(name="colour", value="blue", x=120, y=600, selected=False)
    form.choice(name="city", options=["Chennai", "Madurai"], value="Chennai", x=72, y=540, width=200, height=24)
    canvas.showPage()
    canvas.save()
    return path


def _render(path: Path, index: int = 0) -> Image.Image:
    document = pdfium.PdfDocument(str(path))
    try:
        return document[index].render(scale=1).to_pil().convert("RGB")
    finally:
        document.close()


def _texts(path: Path) -> list[str]:
    return [page.extract_text() or "" for page in PdfReader(path).pages]


def _count(image: Image.Image, test) -> int:
    return sum(count for count, colour in image.getcolors(1 << 22) if test(colour))


def _is_red(colour) -> bool:
    return colour[0] > 200 and colour[1] < 60 and colour[2] < 60


# Sign PDF


def test_sign_places_signature_where_asked(tmp_path):
    source = _text_pdf(tmp_path / "doc.pdf", ["one", "two"])
    signature = tmp_path / "sign.png"
    Image.new("RGBA", (200, 100), (220, 0, 0, 255)).save(signature)
    output = tmp_path / "out.pdf"

    result = sign_pdf_processor.process(
        output,
        input_path=source,
        signature_path=signature,
        placements=[Placement(page=2, x=0.5, y=0.5, width=0.2)],
    )

    assert result.details == {"Signed pages": 1, "Signatures": 1}
    assert _count(_render(output, 0), _is_red) == 0
    page = _render(output, 1)
    width, height = page.size
    assert _is_red(page.getpixel((int(width * 0.6), int(height * 0.52))))
    assert not _is_red(page.getpixel((int(width * 0.4), int(height * 0.52))))


def test_sign_rejects_missing_page(tmp_path):
    source = _text_pdf(tmp_path / "doc.pdf", ["one"])
    signature = tmp_path / "sign.png"
    Image.new("RGBA", (20, 10), (0, 0, 0, 255)).save(signature)
    with pytest.raises(ValidationError, match="Page 3 does not exist"):
        sign_pdf_processor.process(
            tmp_path / "out.pdf",
            input_path=source,
            signature_path=signature,
            placements=[Placement(page=3, x=0, y=0, width=0.1)],
        )


# PDF Form Filler


def test_list_fields_reports_each_kind(tmp_path):
    fields = {field.name: field for field in list_fields(_form_pdf(tmp_path / "form.pdf"))}
    assert fields["full_name"].kind == "text"
    assert fields["full_name"].max_length == 40
    assert fields["agree"].kind == "checkbox"
    assert fields["colour"].kind == "radio"
    assert set(fields["colour"].options) == {"/red", "/blue"}
    assert fields["city"].kind == "choice"
    assert fields["city"].options == ["Chennai", "Madurai"]


def test_fill_form_sets_values(tmp_path):
    output = tmp_path / "out.pdf"
    fill_form_processor.process(
        output,
        input_path=_form_pdf(tmp_path / "form.pdf"),
        values={"full_name": "Ada Lovelace", "agree": True, "colour": "/blue", "city": "Madurai"},
    )
    values = {name: field.get("/V") for name, field in PdfReader(output).get_fields().items()}
    assert values["full_name"] == "Ada Lovelace"
    assert values["agree"] != "/Off"
    assert values["colour"] == "/blue"
    assert values["city"] == "Madurai"


def test_fill_form_flatten_bakes_answers_into_page(tmp_path):
    output = tmp_path / "out.pdf"
    result = fill_form_processor.process(
        output,
        input_path=_form_pdf(tmp_path / "form.pdf"),
        values={"full_name": "Ada Lovelace"},
        flatten=True,
    )
    assert result.details["Flattened"] == "Yes"
    assert not PdfReader(output).get_fields()
    assert "Ada Lovelace" in _texts(output)[0]


def test_fill_form_rejects_unknown_field_and_bad_option(tmp_path):
    form = _form_pdf(tmp_path / "form.pdf")
    with pytest.raises(ValidationError, match="no field named 'nope'"):
        fill_form_processor.process(tmp_path / "a.pdf", input_path=form, values={"nope": "x"})
    with pytest.raises(ValidationError, match="not an option"):
        fill_form_processor.process(tmp_path / "b.pdf", input_path=form, values={"colour": "/green"})
    with pytest.raises(ValidationError, match="at most 40 characters"):
        fill_form_processor.process(tmp_path / "c.pdf", input_path=form, values={"full_name": "x" * 41})


def test_fill_form_refuses_pdf_without_form(tmp_path):
    with pytest.raises(ValidationError, match="no fillable form fields"):
        fill_form_processor.process(
            tmp_path / "out.pdf", input_path=_text_pdf(tmp_path / "doc.pdf", ["x"]), values={}
        )


# Redact PDF


def test_redact_removes_matching_words_and_metadata(tmp_path):
    source = tmp_path / "doc.pdf"
    canvas = Canvas(str(source), pagesize=(595, 842))
    canvas.setTitle("Secret title")
    canvas.setFont("Helvetica", 18)
    canvas.drawString(72, 740, "Contact ada@example.com today")
    canvas.showPage()
    canvas.drawString(72, 740, "Nothing here")
    canvas.showPage()
    canvas.save()
    output = tmp_path / "out.pdf"

    result = redact_pdf_processor.process(
        output, input_path=source, boxes=[], terms=["ADA@EXAMPLE.COM"], match_case=False
    )

    reader = PdfReader(output)
    assert "ada@example.com" not in (reader.pages[0].extract_text() or "")
    assert "Nothing here" in (reader.pages[1].extract_text() or "")
    assert not (reader.metadata or {}).get("/Title")
    assert result.details["Redacted pages"] == 1


def _pdf_with_scans(path: Path, pages: list[str | None]) -> Path:
    """A PDF with a text page per string, a picture-only page per None and a blank page per empty string."""
    canvas = Canvas(str(path), pagesize=(595, 842))
    for text in pages:
        if text is None:
            canvas.drawInlineImage(Image.new("RGB", (60, 80), "lightgray"), 0, 0, 595, 842)
        elif text:
            canvas.drawString(72, 740, text)
        canvas.showPage()
    canvas.save()
    return path


def test_redact_warns_about_words_it_did_not_find(tmp_path):
    source = _text_pdf(tmp_path / "in.pdf", ["Contact: jane@example.com"])
    result = redact_pdf_processor.process(
        tmp_path / "out.pdf", input_path=source, terms=["jane@example.com", "Kumar", "Kumar"]
    )
    assert result.warnings == ['Not found, so not hidden by the word search: "Kumar".']


def test_redact_has_no_warning_when_every_word_was_found(tmp_path):
    source = _pdf_with_scans(tmp_path / "in.pdf", ["Contact: Kumar", ""])
    result = redact_pdf_processor.process(tmp_path / "out.pdf", input_path=source, terms=["Kumar"])
    assert result.warnings == []


def test_redact_says_which_pages_the_word_search_cannot_read(tmp_path):
    source = _pdf_with_scans(tmp_path / "in.pdf", ["Contact: Kumar", None, "", None])
    result = redact_pdf_processor.process(tmp_path / "out.pdf", input_path=source, terms=["Kumar"])
    assert len(result.warnings) == 1
    assert "Pages without readable text: 2, 4." in result.warnings[0]


def test_redact_on_a_scan_with_a_box_and_a_word_warns_about_both(tmp_path):
    source = _pdf_with_scans(tmp_path / "in.pdf", [None])
    box = Box(page=1, x=0.1, y=0.1, width=0.2, height=0.1)
    result = redact_pdf_processor.process(tmp_path / "out.pdf", input_path=source, boxes=[box], terms=["Kumar"])
    assert '"Kumar"' in result.warnings[0]
    assert "Page without readable text: 1." in result.warnings[1]
    only_box = redact_pdf_processor.process(tmp_path / "box.pdf", input_path=source, boxes=[box])
    assert only_box.warnings == []


def test_redact_with_only_a_word_on_a_long_scan_says_to_draw_boxes(tmp_path):
    source = _pdf_with_scans(tmp_path / "in.pdf", [None] * 12)
    with pytest.raises(ValidationError, match="None of the words.* 9, 10 and 2 more. Draw boxes"):
        redact_pdf_processor.process(tmp_path / "out.pdf", input_path=source, terms=["Kumar"])


def test_redact_box_paints_black(tmp_path):
    source = _text_pdf(tmp_path / "doc.pdf", ["keep"])
    output = tmp_path / "out.pdf"
    redact_pdf_processor.process(
        output,
        input_path=source,
        boxes=[Box(page=1, x=0.25, y=0.25, width=0.5, height=0.5)],
        terms=[],
        match_case=False,
    )
    page = _render(output)
    width, height = page.size
    assert page.getpixel((width // 2, height // 2)) == (0, 0, 0)
    assert page.getpixel((10, 10))[0] > 200


def test_redact_needs_something_found(tmp_path):
    source = _text_pdf(tmp_path / "doc.pdf", ["hello"])
    with pytest.raises(ValidationError, match="Draw a box or enter a word"):
        redact_pdf_processor.process(tmp_path / "a.pdf", input_path=source, boxes=[], terms=[], match_case=False)
    with pytest.raises(ValidationError, match="None of the words were found"):
        redact_pdf_processor.process(
            tmp_path / "b.pdf", input_path=source, boxes=[], terms=["absent"], match_case=False
        )
    with pytest.raises(ValidationError, match="None of the words were found"):
        redact_pdf_processor.process(
            tmp_path / "c.pdf", input_path=source, boxes=[], terms=["HELLO"], match_case=True
        )


# HTML to PDF


@needs_pango
def test_html_renders_unicode_and_page_size(tmp_path):
    source = tmp_path / "page.html"
    source.write_text("<h1>Hello Привет</h1><p>Second</p>", encoding="utf-8")
    output = tmp_path / "out.pdf"
    html_to_pdf_processor.process(output, input_path=source, page_size="a4")

    text = _texts(output)[0]
    assert "Hello" in text and "Привет" in text
    box = PdfReader(output).pages[0].mediabox
    assert round(float(box.width)) == 595 and round(float(box.height)) == 842


def _blue_png_base64() -> str:
    buffer = io.BytesIO()
    Image.new("RGB", (4, 4), "blue").save(buffer, "PNG")
    return base64.b64encode(buffer.getvalue()).decode()


@needs_pango
def test_html_never_loads_disk_or_network(tmp_path):
    secret = tmp_path / "secret.png"
    Image.new("RGB", (40, 40), "red").save(secret)
    style = tmp_path / "style.css"
    style.write_text("body { background: red; }")
    source = tmp_path / "page.html"
    source.write_text(
        f'<link rel="stylesheet" href="file://{style}"><p>x</p>'
        f'<img src="file://{secret}"><img src="{secret}"><img src="http://127.0.0.1:9/a.png">'
        f'<img src="data:image/png;base64,{_blue_png_base64()}">',
        encoding="utf-8",
    )
    output = tmp_path / "out.pdf"
    html_to_pdf_processor.process(output, input_path=source)

    assert sum(len(page.images) for page in PdfReader(output).pages) == 1
    assert _count(_render(output), _is_red) == 0


@needs_pango
def test_loading_weasyprint_keeps_truncated_images_refused():
    html_render_service.load_weasyprint()
    assert ImageFile.LOAD_TRUNCATED_IMAGES is False


def test_missing_pango_gives_plain_message(monkeypatch):
    real_import = builtins.__import__

    def failing_import(name, *args, **kwargs):
        if name == "weasyprint":
            raise OSError("cannot load library 'libpango-1.0-0'")
        return real_import(name, *args, **kwargs)

    monkeypatch.setattr(builtins, "__import__", failing_import)
    with pytest.raises(ValidationError, match="Pango text library is not installed"):
        html_render_service.load_weasyprint()


# EPUB to PDF


def _png_bytes() -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (60, 40), "red").save(buffer, "PNG")
    return buffer.getvalue()


def _epub(path: Path, chapters: dict[str, str], spine: list[str], extra: dict | None = None) -> Path:
    manifest = "".join(
        f'<item id="{name}" href="text/{name}.xhtml" media-type="application/xhtml+xml"/>'
        for name in chapters
    )
    itemrefs = "".join(f'<itemref idref="{name}"/>' for name in spine)
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("mimetype", "application/epub+zip")
        archive.writestr(
            "META-INF/container.xml",
            '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" '
            'version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf" '
            'media-type="application/oebps-package+xml"/></rootfiles></container>',
        )
        archive.writestr(
            "OEBPS/content.opf",
            '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0">'
            '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Test Book</dc:title>'
            f"</metadata><manifest>{manifest}</manifest><spine>{itemrefs}</spine></package>",
        )
        for name, body in chapters.items():
            archive.writestr(f"OEBPS/text/{name}.xhtml", f"<html><head>{body[0]}</head><body>{body[1]}</body></html>")
        for name, data in (extra or {}).items():
            archive.writestr(name, data)
    return path


@needs_pango
def test_epub_follows_spine_and_keeps_title(tmp_path):
    book = _epub(
        tmp_path / "book.epub",
        {"one": ("", "<p>CHAPTER ONE</p>"), "two": ("", "<p>CHAPTER TWO</p>")},
        spine=["two", "one"],
    )
    output = tmp_path / "out.pdf"
    epub_to_pdf_processor.process(output, input_path=book)

    text = " ".join(_texts(output))
    assert text.index("CHAPTER TWO") < text.index("CHAPTER ONE")
    assert PdfReader(output).metadata.title == "Test Book"


@needs_pango
def test_epub_loads_its_own_images_and_css_only(tmp_path):
    book = _epub(
        tmp_path / "book.epub",
        {
            "one": (
                '<link rel="stylesheet" href="../style.css"/>',
                '<h1>Heading</h1><img src="../img/pic.png"/><img src="../../../../../etc/hostname"/>'
                '<img src="file:///etc/hostname"/><img src="http://127.0.0.1:9/x.png"/>',
            )
        },
        spine=["one"],
        extra={"OEBPS/style.css": "h1 { color: rgb(0, 160, 0); }", "OEBPS/img/pic.png": _png_bytes()},
    )
    output = tmp_path / "out.pdf"
    epub_to_pdf_processor.process(output, input_path=book)

    assert sum(len(page.images) for page in PdfReader(output).pages) == 1
    page = _render(output)
    assert _count(page, lambda colour: colour[1] > 120 and colour[0] < 60 and colour[2] < 60) > 0


@needs_pango
def test_epub_refuses_drm_and_non_epub(tmp_path):
    book = _epub(
        tmp_path / "drm.epub",
        {"one": ("", "<p>x</p>")},
        spine=["one"],
        extra={"META-INF/encryption.xml": "<encryption/>"},
    )
    with pytest.raises(ValidationError, match="DRM"):
        epub_to_pdf_processor.process(tmp_path / "a.pdf", input_path=book)

    plain = tmp_path / "plain.zip"
    with zipfile.ZipFile(plain, "w") as archive:
        archive.writestr("a.txt", "hello")
    with pytest.raises(ValidationError, match="not an EPUB"):
        epub_to_pdf_processor.process(tmp_path / "b.pdf", input_path=plain)


@needs_pango
def test_html_and_epub_endpoints(client, tmp_path):
    upload = client.post(
        "/api/v1/files/upload?kind=text", files={"file": ("page.html", b"<p>Hello endpoint</p>")}
    )
    assert upload.status_code == 200
    response = client.post("/api/v1/tools/html-to-pdf", json={"file_id": upload.json()["file_id"]})
    assert response.status_code == 200, response.text
    assert response.json()["page_count"] == 1

    book = _epub(tmp_path / "book.epub", {"one": ("", "<p>Hi</p>")}, spine=["one"])
    upload = client.post("/api/v1/files/upload?kind=zip", files={"file": ("book.epub", book.read_bytes())})
    assert upload.status_code == 200
    response = client.post("/api/v1/tools/epub-to-pdf", json={"file_id": upload.json()["file_id"]})
    assert response.status_code == 200, response.text


def test_sign_form_and_redact_endpoints(client, tmp_path):
    def upload(path: Path, kind: str = "pdf") -> str:
        response = client.post(
            f"/api/v1/files/upload?kind={kind}", files={"file": (path.name, path.read_bytes())}
        )
        assert response.status_code == 200, response.text
        return response.json()["file_id"]

    signature = tmp_path / "sign.png"
    Image.new("RGBA", (40, 20), (0, 0, 0, 255)).save(signature)
    response = client.post(
        "/api/v1/tools/sign-pdf",
        json={
            "file_id": upload(_text_pdf(tmp_path / "doc.pdf", ["a"])),
            "signature_id": upload(signature, "image"),
            "placements": [{"page": 1, "x": 0.1, "y": 0.1, "width": 0.2}],
        },
    )
    assert response.status_code == 200, response.text

    form_id = upload(_form_pdf(tmp_path / "form.pdf"))
    fields = client.post("/api/v1/tools/form-fields", json={"file_id": form_id})
    assert {field["name"] for field in fields.json()["fields"]} == {"full_name", "agree", "colour", "city"}
    filled = client.post(
        "/api/v1/tools/fill-form", json={"file_id": form_id, "values": {"agree": True}}
    )
    assert filled.status_code == 200, filled.text

    redacted = client.post(
        "/api/v1/tools/redact",
        json={"file_id": upload(_text_pdf(tmp_path / "r.pdf", ["secret"])), "terms": ["secret", "Kumar"]},
    )
    assert redacted.status_code == 200, redacted.text
    assert "Kumar" in redacted.json()["warnings"][0]
    bad = client.post("/api/v1/tools/redact", json={"file_id": form_id})
    assert bad.status_code == 400


# Share PDF


@pytest.fixture
def hosted(monkeypatch):
    monkeypatch.setattr(settings, "auth_required", True)
    monkeypatch.setattr(settings, "supabase_url", SUPABASE_URL)
    monkeypatch.setattr(settings, "supabase_jwt_secret", JWT_SECRET)
    auth_service.rate_limiter.reset()
    yield
    auth_service.rate_limiter.reset()


def _share(client: TestClient, tmp_path: Path, owner: str) -> dict:
    pdf = _text_pdf(tmp_path / f"{owner}.pdf", ["shared page"])
    upload = client.post(
        "/api/v1/files/upload", files={"file": (pdf.name, pdf.read_bytes())}, headers=_auth(owner)
    )
    assert upload.status_code == 200, upload.text
    response = client.post(
        "/api/v1/shares", json={"file_id": upload.json()["file_id"]}, headers=_auth(owner)
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_share_link_opens_without_sign_in(client, hosted, tmp_path):
    share = _share(client, tmp_path, "alice")
    assert share["expires_at"] - time.time() > 23 * 3600

    opened = client.get(share["path"])
    assert opened.status_code == 200
    assert opened.headers["content-type"] == "application/pdf"
    assert opened.headers["content-disposition"].startswith("inline")
    assert opened.headers["x-robots-tag"].startswith("noindex")
    assert opened.content.startswith(b"%PDF")


def test_share_needs_sign_in_to_create(client, hosted):
    assert client.post("/api/v1/shares", json={"file_id": "x"}).status_code == 401


def test_share_revoke_is_owner_only(client, hosted, tmp_path):
    share = _share(client, tmp_path, "alice")
    revoke = f"/api/v1/shares/{share['share_id']}/revoke"

    assert client.post(revoke, headers=_auth("mallory")).status_code == 400
    assert client.get(share["path"]).status_code == 200
    assert client.post(revoke, headers=_auth("alice")).status_code == 200
    assert client.get(share["path"]).status_code == 404


def test_share_expires_and_is_purged(client, hosted, tmp_path, workspace):
    share = _share(client, tmp_path, "alice")
    entry = workspace.root / share_module.SHARES / share["share_id"]
    meta = json.loads((entry / "meta.json").read_text())
    meta["expires_at"] = int(time.time()) - 1
    (entry / "meta.json").write_text(json.dumps(meta))

    assert client.get(share["path"]).status_code == 404
    assert share_module.share_service.purge_expired() == 1
    assert not entry.exists()


def test_share_limits(client, hosted, tmp_path, monkeypatch):
    monkeypatch.setattr(share_module, "MAX_ACTIVE_SHARES", 1)
    _share(client, tmp_path, "alice")
    pdf = _text_pdf(tmp_path / "second.pdf", ["x"])
    upload = client.post(
        "/api/v1/files/upload", files={"file": (pdf.name, pdf.read_bytes())}, headers=_auth("alice")
    )
    second = client.post(
        "/api/v1/shares", json={"file_id": upload.json()["file_id"]}, headers=_auth("alice")
    )
    assert second.status_code == 400
    assert "live links" in second.json()["detail"]
    assert _share(client, tmp_path, "bob")["share_id"]

    monkeypatch.setattr(share_module, "MAX_SHARE_BYTES", 10)
    too_big = client.post(
        "/api/v1/shares", json={"file_id": upload.json()["file_id"]}, headers=_auth("alice")
    )
    assert "up to" in too_big.json()["detail"]


def test_share_bad_ids_are_not_found(client):
    assert client.get("/api/v1/shares/..%2F..%2Fresults").status_code == 404
    assert client.get("/api/v1/shares/0123456789abcdef0123456789abcdef").status_code == 404
