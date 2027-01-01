# YOGAN-Toolz — Project Documentation

Complete reference for the whole system: what it is, what it is built from, how
the two halves fit together, every tool it ships, how the frontend works, and
what could be added next.

Companion documents:

- **[README.md](README.md)** — short orientation and quick start.
- **[RUNBOOK.md](RUNBOOK.md)** — setup, running, testing, transferring to another machine, troubleshooting.
- **[docs/TOOLS.md](docs/TOOLS.md)** - user-facing tool reference.

---

## 1. What this is

A local-first document, image and video toolkit. A browser UI on `:3000`, a
FastAPI service on `:8000`, and 67 tools that process files entirely on the
machine they were opened on.

The design thesis is one sentence: **your files never leave your machine.** No
cloud, no API keys, no telemetry, no account, no database. Two planned tools
that would have needed an LLM (AI Summarizer, Translate) were removed rather
than send documents to a third party.

Seven tools reach the internet by definition. **YouTube download**, **YouTube to
MP3**, **Pinterest download**, **Instagram Reels download**, **Instagram Post
download**, **Instagram Story download** and **Threads video download**, fetch from those platforms.
YouTube to MP3 is in the Audio hub, the others in the Social hub. They retrieve and never send - no
document, no filename, no identifier of yours - and they are the only outbound
paths in the application. One flag (`YOGAN_ENABLE_DOWNLOADS` /
`NEXT_PUBLIC_ENABLE_DOWNLOADS`) switches all seven off; the old
`YOGAN_ENABLE_YOUTUBE` / `NEXT_PUBLIC_ENABLE_YOUTUBE` names are still read as a
fallback.

Every tool is an independent vertical: its own page, processor, schema,
endpoint, and tests. They share only the file, validation, workspace, image,
ffmpeg and social video services. There is deliberately no generic "do a thing to a
PDF" processor.

### At a glance

| | |
|---|---|
| Tools | 67 - 23 PDF, 11 image, 10 video, 10 audio, 7 file, 6 social |
| Backend | Python 3.12, FastAPI, ~6,400 lines in `backend/src` |
| Tests | 882 collected |
| Frontend | Next.js 16, React 19, ~3,600 lines, 44 static routes |
| External services | none |
| Outbound network calls | the seven link downloaders, behind one flag |
| Persistent storage | none — files expire on a TTL |

---

## 2. Everything it is built from

### 2.1 Backend Python packages

Declared in [backend/pyproject.toml](backend/pyproject.toml), pinned by
`backend/uv.lock`, installed by `uv sync`. Everything not listed here is
transitive and must not be installed by hand.

| Package | Version in use | What it does here |
|---|---|---|
| `fastapi` | 0.139+ | the HTTP API, request schemas, OpenAPI docs |
| `uvicorn[standard]` | 0.34+ | the ASGI server |
| `python-multipart` | 0.0.20+ | multipart upload parsing |
| `pydantic-settings` | 2.7+ | `YOGAN_`-prefixed configuration |
| `pypdf` | 6.0+ | merge, split, rotate, crop, remove/extract/organize pages; merges the page number, watermark and OCR text overlays onto pages |
| `pikepdf` | 10.10+ | protect, unlock, repair, Compress PDF structure and in-place image replacement. Bundles `libqpdf`, so no system qpdf is needed |
| `pypdfium2` | 5.0+ | rendering: PDF to JPG and the page images OCR PDF reads. Google's PDFium engine, Apache-2.0 / BSD-3-Clause, bundled in the wheel |
| `reportlab` | 4.2+ | BSD. Draws the one-page overlays for Add page numbers and Add watermark, the invisible text layer for OCR PDF, and the pages of TXT and CSV to PDF |
| `python-pptx` | 1.0+ | MIT. Writes PDF to PPT's slides. Pulls in `lxml` (BSD-3-Clause) and `XlsxWriter` (BSD-2-Clause) |
| `weasyprint` | 66+ | BSD-3-Clause. HTML and EPUB to PDF. Pulls in `pydyf`, `tinycss2`, `cssselect2` (BSD), `tinyhtml5`, `fonttools` (MIT) and `Pyphen` (used under MPL-1.1 / LGPL). Needs the system Pango library (LGPL) |
| `Pillow` | 12.3 | all image encode/decode; JPG to PDF; PDF to JPG encoding; Compress PDF JPEG re-encoding; GIF output checks |
| `opencv-python-headless` | 5.0 | GrabCut, inpainting, CLAHE, non-local-means denoise, upscale sharpening |
| `numpy` | 2.5 | the array bridge between Pillow and OpenCV in `image_service`, and between Pillow and RapidOCR |
| `rapidocr` | 3.10+ (below 4) | Apache-2.0. OCR PDF: PP-OCR text detection and recognition. The wheel bundles the PP-OCRv6 detection and angle models; the English recognition model is vendored in `backend/src/app/models/ocr` |
| `onnxruntime` | 1.20+ | MIT. Runs the PP-OCR models on the CPU for `rapidocr` |
| `imageio-ffmpeg` | 0.8.2+ | ships a **static ffmpeg 9.0.2**; drives the video and audio tools and the social downloader mux. The 7.0.2 binary in earlier releases crashed on MPEG-TS (`.ts`, `.mts`, `.m2ts`) |
| `yt-dlp` | 2026.07 | Pinterest and Instagram metadata and download |
| `pytest`, `httpx` | dev group | test runner and API test client, installed by `uv sync` by default |

### 2.2 System packages

None. Every tool runs on what the Python wheels bundle: `pikepdf` carries
`libqpdf`, `pypdfium2` carries PDFium, `imageio-ffmpeg` carries ffmpeg. The
backend Docker image installs no apt packages.

Dropping PyMuPDF and the ghostscript binary also removed the last AGPL
components, so anyone building on this MIT-licensed project (see
[LICENSE](LICENSE)) takes on no AGPL obligations. OCR has since returned on a
pip-only, permissive stack: RapidOCR (Apache-2.0) on ONNX Runtime (MIT) with
PaddleOCR PP-OCR models (Apache-2.0). No Tesseract, no ghostscript, no system
package. Its new transitive packages (`shapely`, `pyclipper`, `omegaconf`,
`protobuf`, `flatbuffers`, `colorlog`, `requests`, `six`, `tqdm`) are MIT, BSD,
Apache-2.0 or, for `tqdm`, MPL-2.0 and MIT; none is GPL or AGPL.

**Explicitly not needed:** a system qpdf, a system ffmpeg (the wheel's static build is used and
a system copy is ignored), a system OpenCV (the headless wheel bundles its own
libraries and needs no `libgl1`/`libglib2.0`), any database, any broker, any key.

### 2.3 Bundled ffmpeg capabilities

`imageio-ffmpeg` ships ffmpeg **9.0.2** (static, GPL-3.0 build). What it can
and cannot do decides what video tools are possible without new dependencies.
Probed directly:

| Present | `subtitles`, `ass` (libass), `overlay`, `drawbox`, `drawtext`, `delogo`, `loudnorm`, `volume`, `amix`, `acrossfade`, `xfade`, `fade`, `vidstabdetect`, `tile`, `hstack`, `vstack`, `boxblur`, `pixelize`, `reverse`, `colorchannelmixer` |
|---|---|

Encoders available: `libx264`, `libx265`, `libvpx-vp9`, `libmp3lame`, `aac`,
`gif`, `webp`.

### 2.4 Pillow capabilities

Probed on Pillow 12.3: `freetype2` available (real font rendering), `raqm`
available (complex text shaping), WebP available. Save support: `ICO` yes,
`save_all` (multi-frame) for `GIF`, `WEBP`, `TIFF` and `PDF`. No `APNG`.

### 2.5 Frontend packages

Declared in [frontend/package.json](frontend/package.json), pinned by
`package-lock.json`, installed by `npm ci`.

| Package | Version | What it does here |
|---|---|---|
| `next` | 16.2.10 | the app framework, App Router, static export of every tool page |
| `react`, `react-dom` | 19.2.4 | the UI runtime |
| `tailwindcss` + `@tailwindcss/postcss` | 4 | the styling engine behind the design system |
| `lucide-react` | 1.24 | every tool and UI icon |
| `pdfjs-dist` | 6.1 | client-side PDF page thumbnails for the page-picker tools |
| `mediabunny` | 1.66 | trims video, and compresses, converts and crops large ones, in the browser through WebCodecs. MPL-2.0, used unmodified |
| `typescript`, `eslint`, `eslint-config-next`, `@types/*` | — | dev only |

### 2.6 Tooling

| Tool | Use |
|---|---|
| `uv` | the only supported way to install and run the backend. Creates `.venv`, fetches Python 3.12 if absent |
| `npm ci` | frontend install, straight from the lockfile |
| `pytest` | the whole backend suite; hermetic by default |
| `ruff` (via `uvx`) | optional lint pass; not wired into CI |
| `scripts/start.sh` | starts both halves, waits for API health, stops both on Ctrl-C |

---

## 3. Architecture

### 3.1 Layout

```
backend/src/app/
  main.py              app assembly, CORS, exception handlers, purge loop
  config.py            YOGAN_-prefixed settings
  logging_config.py    JSON formatter, filename redaction, audit trail

  api/v1/
    files.py           POST /api/v1/files/upload
    results.py         GET  /api/v1/results/{id}/download
    tools/             merge, split, pages, optimize, convert, edit,
                       edit_more, security, images, media

  schemas/             one module per router; request models and ranges

  services/            shared, never duplicated inside a processor
    file_service.py        upload intake, result slots, result registration
    request_guard.py       checks the sign-in and the size of a request before its
                           body is read
    work_slots.py          hosted mode: how many jobs run at once, in all and per user
    validation_service.py  input inspection and output validation for PDF,
                           image, GIF, video, audio and ZIP
    workspace_service.py   disk layout, 0700/0600 modes, TTL purge
    image_service.py       image load/save, EXIF orientation, alpha handling,
                           encoder options, OpenCV array bridge
    ffmpeg_service.py      the one ffmpeg subprocess runner
    social_video_service.py  networked code: per-platform host allowlist,
                           probe, download, shared network limits
    youtube_service.py     networked code: YouTube link to video id, quality
                           ladder, stream picking, video and sound download
    threads_service.py     networked code: Threads link to post code, reads the
                           post out of its public page, video download
    page_selection.py      the "1-5, 8" range syntax, shared by every page tool
    overlay_service.py     reportlab-drawn overlays merged onto pages with pypdf,
                           shared by Add page numbers and Add watermark
    ocr_service.py         the RapidOCR engine: built once, model SHA-256
                           checked, inference serialised
    tool_service.py        runs a processor into a result slot

  processors/          one module per operation - 48 of them
    base.py            the shared contract: logging + mandatory validation

  models/ocr/          the vendored English recognition model, its README
                       (source, SHA-256) and its Apache-2.0 LICENSE

frontend/
  app/page.tsx              landing: the scroll story, file finder, tools, FAQ
  components/home/          that page's parts; scene/ is its three.js 3D story
  app/pdf|images|videos|audio|files|social/
                            one hub per domain
  app/<slug>/page.tsx       one page per tool, 63 of them
  app/globals.css           base styles: panels, buttons, tiles, drop box
  app/theme.css             colours per kind of file and the shared page parts
  components/               shared UI
  lib/tools.ts              the tool registry that drives all navigation
  lib/api.ts                typed API client
  lib/thumbnails.ts         client-side pdf.js rendering
  lib/credentials.ts        in-memory-only password memory
```

### 3.2 Request lifecycle

```
browser
  │ POST /api/v1/files/upload?kind=pdf|image|video|damaged_pdf
  ▼
files.py ──> file_service.save_upload
               streams to disk in 1 MB chunks, enforcing the size cap
               validation_service inspects by kind
               workspace_service writes meta.json, mode 0600
             returns {file_id, page_count, encrypted, kind, details}
  │
  │ POST /api/v1/tools/<name>  {file_id, ...options}
  ▼
tools/<router>.py ──> tool_service.run_tool
                        file_service.create_result_slot   reserve result dir
                        processor.process(output_path, **options)
                          ├─ logs tool.started
                          ├─ _run  writes the file
                          ├─ validation_service re-opens and verifies it
                          │    fails  -> file deleted, exception raised
                          └─ logs tool.completed
                        file_service.register_result
                      returns {status, result_id, filename, page_count?,
                               file_count?, details}
  │
  │ GET /api/v1/results/{id}/download[?preview=true]
  ▼
results.py  streams the file, audits it as a download or a preview
```

### 3.3 The three rules

**Output is always validated.** `PDFProcessor.process` in
[backend/src/app/processors/base.py](backend/src/app/processors/base.py) reopens
every result and deletes it if invalid, so a processor structurally cannot
report success on a file nobody verified. The output suffix picks the check:

| Suffix | Validator | Also checks |
|---|---|---|
| `.zip` | `validate_archive_output` | not corrupt, entry count matches |
| `.pdf` | `validate_output` | signature, readable, page count, encryption state |
| `.mp4 .webm .mov .mkv .avi` | `validate_video_output` | re-decodes and reads the stream |
| `.mp3 .wav .m4a .aac` | `validate_audio_output` | re-decodes, parses duration |
| anything else | `validate_image_output` | Pillow verify + reopen |

GIF output additionally goes through `validate_animation_output`, which rejects
a single-frame GIF — a silent failure for a tool whose whole point is motion.

**Tool pages start empty.** Only the upload control is rendered until a file
passes server-side validation. Controls appear after that, and are replaced by
Download / Process another once processing completes.

**Secrets never travel outward.** Passwords are used once and forgotten: never
logged, never stored, never echoed. FastAPI's default 422 handler replays the
submitted value, so `main.py` installs a replacement that returns only the field
location and message.

---

## 4. Data and confidentiality model

### 4.1 Where files live

`~/.local/share/yogan-toolz/workspace/{uploads,results}/<uuid>/`. Not `/tmp`,
which every account on the box can list. `umask(0o077)` is set at startup;
directories are `0700` and files `0600`, and `secure_open` creates files
owner-only from the first byte rather than fixing modes afterwards.

Each entry carries a `meta.json` with the stored filename, page count,
encryption flag, kind and display details.

### 4.2 How files disappear

A purge loop runs every 5 minutes, plus once at startup. The TTL is 15 minutes
of **idle** time, not age: reading an entry resets its clock, so work in
progress is never purged out from under you, while abandoned files still expire.

### 4.3 What gets logged

JSON, one object per line, at `~/.local/share/yogan-toolz/audit.log`, created
`0600`.

| Event | Emitted when |
|---|---|
| `upload.stored` | a file passed validation and was written |
| `tool.started` / `tool.completed` / `tool.failed` | every processor run |
| `protect.succeeded`, `unlock.succeeded`, `unlock.rejected` | the password tools |
| `result.previewed` | the UI rendered a result inline (`?preview=true`) |
| `result.downloaded` | the user actually took the file |
| `workspace.purged` | the TTL sweep removed entries |

`result.previewed` is separate from `result.downloaded` on purpose: a preview is
not a download, and an audit trail that conflates them cannot answer "what did
this user actually take off the machine".

Filenames are logged as a digest via `file_label()`, never raw, unless
`YOGAN_LOG_FILENAMES=true`. The formatter scrubs any key named
password/secret/token as a backstop. `extra=` must never use `filename`,
`module`, `message`, `args` or `name` — Python's `LogRecord` owns those and
raises `KeyError` at runtime.

### 4.4 Known limits, stated plainly

- **No authentication.** Anything running as your user can call the API. That is
  why it binds to localhost. Do not run it with `--host 0.0.0.0`.
- **Deletion is `unlink`, not a secure wipe.**
- **Passwords live in browser memory** during a session, by design — never
  `localStorage` or `sessionStorage`, both of which write to disk.

---

## 5. The 67 tools

Every row is a shipped vertical: processor, tests, schema, endpoint, page and
registry entry. A tool lives on the hub for the file you *bring* it, not the file
it returns — JPG to PDF starts from an image, so it sits under Images.

### 5.1 PDF tools (23)

| Tool | Endpoint | Library | Verified behaviour |
|---|---|---|---|
| Merge PDF | `POST /tools/merge` | pypdf | 100 files to one document, order respected |
| Split PDF | `POST /tools/split` | pypdf | ranges to one PDF; every-page / every-N to a ZIP |
| Remove pages | `POST /tools/remove-pages` | pypdf | removing 2-4 of 8 leaves 1, 5, 6, 7, 8 |
| Extract pages | `POST /tools/extract-pages` | pypdf | "1, 5-6" yields exactly those three pages |
| Organize PDF | `POST /tools/organize` | pypdf | drag-reorder and delete, verified by page labels |
| Compress PDF | `POST /tools/compress` | pikepdf + Pillow | 6.2 MB two-page 300 DPI scan to 434 KB at balanced, 92 KB at maximum |
| Repair PDF | `POST /tools/repair` | pikepdf | chopped xref table, all 8 pages recovered |
| OCR PDF | `POST /tools/ocr-pdf` | pypdfium2 + RapidOCR + reportlab + pypdf | three-page sample (upright scan, sideways scan shown via `/Rotate 90`, born-digital page): 2 of 3 pages recognised, 8 lines, every word read back by pypdf, scan images byte-identical |
| PDF to JPG | `POST /tools/pdf-to-image` | pypdfium2 + Pillow | 1 page to a bare image, many to a ZIP; 300 DPI gives 2480x3509 |
| Rotate PDF | `POST /tools/rotate` | pypdf | `/Rotate` per page; two 90 turns accumulate to 180 |
| Add page numbers | `POST /tools/page-numbers` | reportlab + pypdf | position and start number honoured on every page |
| Add watermark | `POST /tools/watermark` | reportlab + pypdf | text stamped at the chosen opacity, angle and size |
| Crop PDF | `POST /tools/crop` | pypdf | margins trimmed on one page or the whole document |
| Protect PDF | `POST /tools/protect` | pikepdf | AES-256 verified (bits=256, aesv3, R=6) |
| Unlock PDF | `POST /tools/unlock` | pikepdf | encryption removed, pages intact, wrong password rejected |
| Flatten PDF | `POST /tools/flatten` | pikepdf | a filled text field's value is in the page text and `/AcroForm` is gone; an annotation with an appearance is drawn into the page |
| PDF to PPT | `POST /tools/pdf-to-ppt` | pypdfium2 + python-pptx | 3 pages to 3 slides, slide size from the first page, clamped to PowerPoint's 1 to 56 inch range |
| PDF Reader | none, in the browser | pdf.js | renders pages as they scroll into view; nothing is uploaded |
| Sign PDF | `POST /tools/sign-pdf` | reportlab + pypdf | a signature placed at (0.5, 0.5) on page 2 lands there and nowhere else; transparency kept |
| PDF Form Filler | `POST /tools/form-fields`, `POST /tools/fill-form` | pypdf + pikepdf | text, checkbox, radio and choice fields read and filled; max length and options enforced; Lock the answers flattens them into the page |
| Redact PDF | `POST /tools/redact` | pypdfium2 + pypdf | a found word is gone from the extracted text; redacted pages are re-rendered as images, document info and forms dropped; warns about words not found and pages without text, such as scans |
| Share PDF | `POST /shares`, `GET /shares/{id}` | none | link opens without sign-in, only its owner can switch it off, 404 after 24 hours, then purged |

Unlock is **not a cracker**. It removes protection from a PDF the user can
already open, and its wrong-password error is vague on purpose so it confirms
nothing about the password.

**Compress PDF** always runs a lossless qpdf pass through pikepdf. The balanced
and maximum levels also downsample page images above a DPI threshold (balanced:
above 200 DPI to 150 DPI at JPEG quality 75; maximum: above 120 DPI to 96 DPI at
quality 50), re-encoding them with Pillow and writing them back in place via
pikepdf. Only 8-bit RGB or grey images (DeviceRGB, DeviceGray, ICCBased with 1
or 3 components) without `/Mask` or `/Decode` are touched; soft masks
(`/SMask`) are kept, and CMYK, indexed, JBIG2, JPX and CCITT images are left
as they are.

**PDF to JPG** renders with pypdfium2 behind a module-level lock, because PDFium
is not thread-safe and sync endpoints run on a thread pool. Pillow encodes the
JPG, PNG or WEBP.

**Add page numbers** and **Add watermark** share
[overlay_service.py](backend/src/app/services/overlay_service.py): reportlab
draws a one-page overlay per target page and pypdf merges it on. A rotated
page has its `/Rotate` baked into the content first, so the stamp lands upright
as the page is seen.

**OCR PDF** adds an invisible, searchable text layer to scanned pages and leaves
everything already on the page alone. Per page:

1. PDFium (pypdfium2) checks for an existing text layer. Pages that have one are
   skipped unless the user turns off *Skip pages that already have text*.
2. The page is rendered in greyscale at 300 DPI, as it is seen, so `/Rotate` is
   applied. Rendering shares PDF to JPG's module-level PDFium lock, taken per
   page so a long OCR run never blocks other PDFium work for minutes.
3. RapidOCR finds and reads the text lines: PP-OCRv6 small detection and the
   angle classifier come inside the `rapidocr` wheel; recognition uses the
   English PP-OCRv5 mobile model vendored in
   [backend/src/app/models/ocr](backend/src/app/models/ocr). The bundled
   multilingual model drops the space between letters and digits
   ("INVOICE2026-1187"); the English model kept every word in testing.
4. reportlab draws each line in Helvetica with text render mode 3 (invisible),
   sized to the box height and stretched horizontally to the box width, so a
   selection lines up with the scan.
5. pypdf merges that overlay onto the page in the writer, mapped back through
   the page's `/Rotate` and crop box. Unlike the stamp tools, `/Rotate` is kept
   and the original content stream is wrapped in `q`/`Q`, not rewritten; image
   streams are copied byte for byte.

The engine is built lazily, once per process, behind a lock, and inference is
serialised by a second lock because RapidOCR keeps per-call state on the
instance. Before first use the recognition model's SHA-256 is checked
(`c3461add...24be8`); a missing or different file stops the tool with a message
pointing at the model README. Nothing is downloaded at runtime, which a test
proves by refusing every socket connection while a fresh engine loads and reads.

Licenses: RapidOCR Apache-2.0, ONNX Runtime MIT, PP-OCR models Apache-2.0
(PaddleOCR weights, RapidAI ONNX conversion; the text ships next to the model).

Limits, stated plainly:

- Tuned for printed English and other Latin-script text. Handwriting, other
  scripts and vertical text come out poorly or not at all.
- About 3 s per A4 page on a laptop CPU (2 pages in 5.4 s, model load included),
  slower on a small shared CPU. `YOGAN_OCR_MAX_PAGES` caps the pages one run
  recognises; unset, hosted mode allows 30 and a self-hosted install has no cap.
- A page whose existing text layer is wrong or partial is skipped by default.
  With skipping off it is read again and the new layer is added beside the old
  one, so a search can match twice.
- Password-protected PDFs are refused with a request to unlock them first; a
  PDF that is already searchable on every page is refused while skipping is on.
- Pages larger than A3 are rendered at a lower DPI (longest side 5,000 px).

PDF to PDF/A was removed together with PyMuPDF, ocrmypdf and the system packages
it needed; its old URL `/pdf-to-pdfa` permanently redirects to `/pdf`. `/ocr-pdf`
used to redirect there too and now serves the new tool.

### 5.2 Image tools (12)

| Tool | Endpoint | Library | Verified behaviour |
|---|---|---|---|
| Resize image | `POST /tools/resize-image` | Pillow | 400x300 fit to width 200 gives 200x150, ratio kept |
| Compress image | `POST /tools/compress-image` | Pillow | 600x400 JPEG at quality 30 drops under a third the size |
| Convert image | `POST /tools/convert-image` | Pillow | PNG to WEBP; alpha flattened to white for JPG/BMP |
| Crop image | `POST /tools/crop-image` | Pillow | 400x300 cropped to 150x120 at (50,40) gives exactly 150x120 |
| Rotate & flip | `POST /tools/rotate-flip-image` | Pillow | 90° clockwise swaps dimensions, checked against a marked corner pixel |
| Upscale image | `POST /tools/upscale-image` | Pillow + OpenCV | 2x/3x/4x Lanczos, exact multiplication, edge-sharpened |
| Remove background | `POST /tools/remove-background` | OpenCV | GrabCut (auto) or colour distance; border to alpha 0, subject to alpha 255 |
| Remove watermark | `POST /tools/remove-watermark` | OpenCV | inpainting (Telea or Navier-Stokes) rebuilds a marked region |
| Auto enhance | `POST /tools/auto-enhance` | OpenCV | CLAHE + autocontrast measurably widens a flat image's tonal range |
| Denoise image | `POST /tools/denoise-image` | OpenCV | non-local means measurably lowers pixel-to-pixel roughness |
| Compare images | `POST /tools/compare-images` | Pillow | taller image scaled down to the shorter's height; small labels in the outer top corners (top-left, top-right), wrapped to fit |
| JPG to PDF | `POST /tools/jpg-to-pdf` | Pillow | images ordered, oriented and margined into one PDF |
| PDF to JPG | `POST /tools/pdf-to-image` | pypdfium2 + Pillow | listed under Images because the output is a picture |

All image work goes through
[image_service.py](backend/src/app/services/image_service.py) so three decisions
are made once: EXIF orientation applied on load (otherwise every phone photo
comes back sideways), alpha flattened only for formats that cannot carry it, and
encoder options kept in one table. A pixel budget of 80 megapixels caps any
resize or upscale before it is built.

### 5.3 Video tools (10)

| Tool | Endpoint | Verified behaviour |
|---|---|---|
| Video to GIF | `POST /tools/video-to-gif` | 4s 640x360 clip to a 320x180 boomerang GIF, 47 frames, 420 KB. Two-pass palette |
| Trim video | in the browser where it can, else `POST /tools/trim-video` | 3s clip trimmed to start 0.5s, length 1.0s gives 1.0s |
| Compress video | `POST /tools/compress-video`; over the upload limit, in the browser where it can | 640x480 at CRF 32 goes 131 KB to 88 KB. In Chrome, a 382 MB 1080p video goes to 113 MB |
| Convert video | `POST /tools/convert-video`; over the upload limit, in the browser where it can, AVI excepted | MP4 to WEBM re-encodes to VP9 + Opus and plays. In Chrome, a 382 MB MOV becomes MP4 in 2 s, picture and sound copied unchanged |
| Extract audio | `POST /tools/extract-audio` | tone track to playable MP3; a track-less video is rejected *before* encoding |
| Merge video | `POST /tools/merge-video` | matching clips joined by stream copy (no re-encode, container kept); mixed clips re-encoded at CRF 18 to the largest frame and highest frame rate, a silent clip padded to match |
| Rotate video | `POST /tools/rotate-video` | 320x240 rotated 90° gives 240x320 |
| Crop video | `POST /tools/crop-video`; over the upload limit, in the browser where it can | 320x240 cropped to 200x150 at (10,10) gives exactly 200x150 |
| Reverse video | `POST /tools/reverse-video` | 1.5s clip plays end to front, audio included |
| Speed control | `POST /tools/speed-video` | factor 2.0 halves duration; 0.25 quadruples it |
| Folder to ZIP | `POST /tools/folder-to-zip` | files land at their folder paths; `..` and duplicate paths rejected |
| Files to ZIP | `POST /tools/folder-to-zip` | same endpoint, each path a bare file name; the page renames repeats to `name (2).ext` |
| TXT to PDF | `POST /tools/txt-to-pdf` | line order kept, form feed starts a page, cp1252 and UTF-16 read, binary refused at upload |
| CSV to PDF | `POST /tools/csv-to-pdf` | header on every page of a 300-row table, semicolons sniffed, markup in cells drawn as text |
| ZIP to PDF | `POST /tools/zip-to-pdf` | page1, page2, page10 in that order; entry names never touch the disk; unpacking past the size limit refused |
| HTML to PDF | `POST /tools/html-to-pdf` | Cyrillic and Tamil shaped; `file://`, plain paths and `http` images and stylesheets are not loaded, `data:` ones are |
| EPUB to PDF | `POST /tools/epub-to-pdf` | spine order kept, title kept; the book's own images and CSS load, `../` escapes and outside URLs do not; DRM refused |

TXT and CSV to PDF draw with the DejaVu Sans fonts vendored in
[backend/src/app/fonts](backend/src/app/fonts) (Bitstream Vera licence, text
alongside), because reportlab's built-in Helvetica covers Latin-1 only. Uploads
for them use the `text` kind, which decodes UTF-8, UTF-16 or cp1252 and refuses
binary data; ZIP to PDF uses the `zip` kind.

HTML and EPUB to PDF render with WeasyPrint. Its fetcher is replaced: it serves
`data:` URIs and, for an EPUB, files from inside the uploaded archive, and refuses
everything else, so a page cannot make the server read its disk or call out.
Pango is the one system library this needs (section 2).

Every video tool runs through
[ffmpeg_service.py](backend/src/app/services/ffmpeg_service.py), so ffmpeg is
always invoked as an argument list (never a shell string), always timed out, and
always logged the same way. A non-zero exit maps to a 400, not a 500: the
near-universal cause is a codec ffmpeg cannot honour, not a bug in the service.

`atempo` accepts only 0.5-2.0 per instance, so Speed control chains instances —
4x is two 2x steps, 0.25x is two 0.5x steps.

### 5.4 Pinterest, Instagram Reels and Instagram Post download

The three networked tools, grouped in the Social hub at `/social`.
[social_video_service.py](backend/src/app/services/social_video_service.py)
treats every URL as attacker-controlled: an unrestricted fetcher would be a
server-side request forgery hole, so a caller could point it at
`169.254.169.254` or an internal host and read the response through the error
path. So:

- **Host allowlist** on the parsed host, full-match, per platform, so neither
  `pinterest.com.evil.test` nor a raw IP gets through. Do not relax it into a
  substring check. `pin.it`
  share links are resolved here one redirect at a time, and every hop must land
  back on a Pinterest host before yt-dlp sees the URL.
- **One extractor only.** yt-dlp runs with `allowed_extractors` set to
  `pinterest` or `instagram`, so a redirect or odd page can never fall through
  to the generic extractor and fetch an arbitrary address.
- **No re-encoding.** Both platforms serve a few renditions of one upload; the
  download takes the best video plus audio, muxes to MP4, then re-opens the file
  and deletes it if it has no picture stream. A reel takes the rendition nearest
  `REEL_KBPS` instead, about 2.5 MB per 10 seconds.
- **Straight from Instagram.** Instagram's servers let any site fetch their
  finished files, as long as the request does not name the page it came from. So
  the lookup returns `direct_urls`, checked against `IMAGE_CDN_SUFFIXES`, and the
  browser saves the post itself, zipping a carousel on the device. That avoids
  the hosted API's slow tunnel, and Instagram sees the visitor's IP address. The
  browser asks `scontent.cdninstagram.com` instead of the nearby server named in the
  link, because those redirect a phone's video request in a way browsers block. When
  it does not work, for example behind a privacy blocker, the page asks the
  download endpoint as before. Pinterest's servers do not allow it: see the relay
  below. A finished video can have fewer pixels than the largest
  rendition the API would pick for a post, which is the price of the speed.
- **Pinterest through a relay.** With `YOGAN_PINTEREST_RELAY_URL` and
  `YOGAN_PINTEREST_RELAY_SECRET` set, the lookup returns a link to a Cloudflare Worker
  (`cloudflare/pinterest-relay.js`) that passes the video on. The API signs the path
  and an expiry time with HMAC-SHA256, and the Worker only ever asks `v1.pinimg.com`.
  Whoever has a link can use it for that one video until it expires. Photo pins, pins
  with a sharper HLS version, and everything when the relay is off or fails go
  through the API.
- **No redirects from a checked host.** Size checks and photo downloads refuse a
  redirect, since it could lead to a host that was never checked.
- **One lookup per post.** Details are kept in memory for `METADATA_KEPT_SECONDS`
  and reused by the download and by everyone else who asks for the same post. The
  part of a share link that tells who shared it does not count. That saves seconds
  and gives Instagram fewer reasons to block the address.
- **No login, no cookies.** Only public posts work. Instagram often answers
  anonymous requests with a login wall after a few downloads from one address;
  the error says so.

**Pinterest photo pins** have no video formats, so the lookup runs with
`ignore_no_formats_error` (Pinterest only) and yt-dlp's metadata still lists the
pin's image sizes. The largest one, normally `originals/`, is fetched directly,
only from `*.pinimg.com` over HTTPS, capped at 50 MB, and saved as JPEG
(transparent PNG areas go white). The tool returns a `.jpg` instead of an `.mp4`.

**Instagram Post download** saves every slide of a post. yt-dlp only handles
video, but its metadata carries each photo's image URLs, so: one metadata read
(`ignore_no_formats_error` keeps photo slides in it), then a yt-dlp download
only if the post has a video, with a `match_filter` that skips photo slides
(yt-dlp forces "No video formats" while downloading, which would otherwise fail
the whole carousel). Photos are fetched directly, only from `*.fbcdn.net` and
`*.cdninstagram.com` over HTTPS, capped at 50 MB, and re-saved as JPEG. One
slide comes back as `.mp4` or `.jpg`; several come back as a ZIP in slide order.
**Instagram Story download** reuses this path with `story=True`: the link must be
`/stories/<user>[/<id>]` or `/stories/highlights/<id>`, yt-dlp runs with only the
`instagram:story` extractor, and it signs in with the cookies file at
`YOGAN_INSTAGRAM_COOKIES_FILE`, copied to a private temporary folder per call
because yt-dlp writes the cookie jar back. Unset, the tool says it is not set up.
yt-dlp lists only the videos of a story, so photo stories are skipped. It is an
admin tool (section 5.7).

The preview thumbnail comes from Instagram's servers too when there are
`direct_urls`. Otherwise it is fetched **server-side**, scaled down to 480 pixels
and inlined as a data URI. The lookup also reads the first `PEEK_BYTES` of the
file, for the size and length shown on the page.

| Guard | Value |
|---|---|
| `MAX_DOWNLOAD_BYTES` | 1 GB for the videos of one post, counted while they arrive |
| `MAX_IMAGE_BYTES` | 50 MB per photo |
| `NETWORK_TIMEOUT_SECONDS` | 30, per socket |
| `LOOKUP_SECONDS`, `DOWNLOAD_SECONDS` | 60 and 300, for all that yt-dlp does in one lookup or download. Short links, previews and photos come on top |
| `MAX_THUMBNAIL_BYTES` | 4 MB |
| `RELAY_LINK_SECONDS` | 3600 |
| `METADATA_KEPT_SECONDS` | 900, for at most 500 posts |

**Legal position, stated plainly:** redistributing someone else's work
infringes copyright, so save your own content or content you have permission to
keep. Off on hosted deployments with `YOGAN_ENABLE_DOWNLOADS=false`.

### 5.5 YouTube download and YouTube to MP3

[youtube_service.py](backend/src/app/services/youtube_service.py) reuses the
social video service's limits and kept lookups, with YouTube's own rules on top:

- **One video, by id.** The link must be on a YouTube host (full match). The
  11-character video id is read out of it (`watch?v=`, `youtu.be/`, `/shorts/`,
  `/live/`, `/embed/`) and yt-dlp only ever sees `https://www.youtube.com/watch?v=<id>`,
  with `allowed_extractors=["youtube"]` and `noplaylist`. Playlist and channel
  links are refused, so one paste can never become many downloads.
- **Deno solves YouTube's JavaScript puzzle.** yt-dlp needs a JavaScript runtime
  and the `yt-dlp-ejs` solver to unlock YouTube's stream addresses; without them
  only low qualities appear. Both are Python dependencies (`deno` ships the
  official binary), handed to yt-dlp as `js_runtimes`. Deno runs the solver in its
  sandbox; nothing is downloaded at run time.
- **Exactly the quality picked.** The lookup lists the qualities the video really
  has, by YouTube's own names (`1080p60 HDR` is 1080p), from 1080p down to 360p,
  or 240p and 144p for old uploads with nothing better. 1080p is the highest, also
  for a 4K video. Per quality it takes, in order: a picture-only stream, the normal
  version before HDR, H.264 (plays everywhere) before VP9 before AV1, the higher
  frame rate, the larger file. m3u8 copies and the volume-levelled DRC sound are skipped. The
  picture is joined with the AAC sound into an MP4 without re-encoding, and the
  processor deletes the file unless it decodes at the size of the stream picked.
- **MP3.** The best sound stream is encoded with LAME at 320, 256, 192 (default)
  or 128 kbps, tagged with the title and channel, and decoded once to check it.
- **The earlier pick is dropped.** Reading a video already makes yt-dlp pick its
  default streams and copy them to the top of the details. Kept there, a
  download of the sound alone would fetch that old pick, so `_unpicked` removes
  them before every download.
- **Bigger limits:** 4 GB and 30 minutes per download, since an hour at 1080p
  can pass 1 GB. Live and upcoming streams are refused.

The browser never contacts YouTube: the preview comes inlined from the server,
and the file comes from the API. Files over 500 MB skip the in-memory download
in pieces and go straight to the browser's own download, so a phone does not
hold gigabytes in memory.

### 5.6 Threads video download

yt-dlp has no Threads extractor, so
[threads_service.py](backend/src/app/services/threads_service.py) reads the post
itself. The link must be on `threads.com` or `threads.net` (full match) and hold
one post code (`/@user/post/<code>` or `/t/<code>`). Only
`https://www.threads.com/t/<code>` is ever fetched, a redirect is followed only to
that same host, and the page is capped at 12 MB.

- **The post comes out of the page's own JSON.** Threads puts it there for
  signed-out visitors. The page also holds replies and other posts, so only the
  object with the link's code counts.
- **Videos only.** A carousel's photos are skipped. An Instagram video shared in
  the post (`linked_inline_media`) is used when the post has none of its own. A
  video inside a quoted post is not: the message says to open that post.
- **Straight from Meta's servers.** The files sit on the same servers as
  Instagram's, so the browser fetches them itself as in 5.4, and the API makes the
  file only when that fails. Threads serves a finished H.264 file with sound,
  usually 720p; its 1080p version is VP9 in separate streams and is not used.
- **When Threads changes its page,** no post is found and the tool says it could
  not be read. `test_threads.py` holds a page in the current shape.

### 5.7 Admin tools

YouTube download and Instagram Story download are for admins only on a hosted
deployment; YouTube to MP3 and every other tool stay open to every signed-in user.
The admins are the owners in `YOGAN_ADMIN_EMAILS` (exact addresses, any case;
a domain entry admits nobody) and whoever an admin makes one on the site. An address counts only when the sign-in proves it
is the user's own: Supabase marks it `email_verified`, or the account came from
Google or GitHub. `require_admin()` in
[auth_service.py](backend/src/app/services/auth_service.py) answers 403 to
everyone else, on `/youtube-download`, `/instagram-story-info` and
`/instagram-story-download`. `GET /session` returns `admin`, and the site hides
the two tools from everyone else's lists, keeps them out of the sitemap, counts
and search data, and marks their pages `noindex`. The page is only a convenience:
the API checks every call. Self-hosted, with sign-in off, everyone is the admin.

**Manage people** (`/admin/people`, in the account menu of admins only) lets an
admin add an address as a normal user or an admin, change it, or remove it.
[people_service.py](backend/src/app/services/people_service.py) keeps the list in
`YOGAN_PEOPLE_FILE` (default `people.json` next to `seats.json`, created 0600),
written atomically and read on every sign-in, so a change works from the next
request. An entry also lets its address in on an invite-only site, as an invite
would, before any open seat is taken. The owners are listed but can only be
changed on the server, and nobody can change their own access, so the site can
never lose its last admin. An unreadable file grants nothing and is never
overwritten. The logs record the acting admin's id and the role, never addresses.

```
GET  /admin/people          -> {people: [{email, role: user|admin, owner}], you}
PUT  /admin/people          {email, role}  add or change
POST /admin/people/remove   {email}        the address in the body, never the URL
```

---

## 6. API reference

Base: `http://localhost:8000/api/v1`. Interactive docs at
`http://localhost:8000/docs`. Hosted deployments
(`YOGAN_AUTH_REQUIRED=true`) switch `/docs`, `/redoc` and `/openapi.json` off.

### Upload

```
POST /files/upload?kind=pdf|image|video|damaged_pdf
     &upload_key=<uuid>   optional: repeating an upload with its key returns the stored copy

POST /api/v1/large-uploads                  start or resume a video over the upload cap (needs R2)
POST /api/v1/large-uploads/{id}/parts       signed links the browser PUTs 16 MB parts to
POST /api/v1/large-uploads/{id}/complete    join the parts; the server then fetches the file
GET  /api/v1/large-uploads/{id}             uploading, fetching (with percent), ready or failed
POST /api/v1/large-uploads/{id}/abort       cancel and delete the parts
     multipart file
  -> {file_id, filename, page_count, encrypted, kind, details}
```

| kind | Validated by |
|---|---|
| `pdf` | pypdf opens it; encrypted PDFs are reported, not rejected |
| `image` | Pillow decodes it; `details` carries resolution and source format so Crop, Remove watermark and Upscale can bound their controls |
| `video` | the bundled ffmpeg decodes it; `details` carries duration, resolution and fps |
| `damaged_pdf` | PDF signature only — Repair's input cannot pass the readable check, which is why it needs repairing |

### Tools

```
POST /tools/merge              {file_ids}
POST /tools/split              {file_id, mode, pages?, every_n?}
POST /tools/remove-pages       {file_id, pages}
POST /tools/extract-pages      {file_id, pages}
POST /tools/organize           {file_id, order}
POST /tools/compress           {file_id, level}
POST /tools/repair             {file_id}
POST /tools/ocr-pdf            {file_id, skip_text_pages?}
POST /tools/pdf-to-image       {file_id, image_format, dpi, quality, pages?}
POST /tools/rotate             {file_id, rotation, pages?}
POST /tools/page-numbers       {file_id, position, start, ...}
POST /tools/watermark          {file_id, text, opacity, angle, size, ...}
POST /tools/crop               {file_id, margins, pages?}
POST /tools/jpg-to-pdf         {file_ids, orientation, margin}
POST /tools/protect            {file_id, password}
POST /tools/unlock             {file_id, password}

POST /tools/resize-image       {file_id, width?, height?, mode?, quality?}
POST /tools/compress-image     {file_id, quality?}
POST /tools/convert-image      {file_id, image_format?, quality?}
POST /tools/crop-image         {file_id, x, y, width, height, quality?}
POST /tools/rotate-flip-image  {file_id, angle?, flip?, quality?}
POST /tools/upscale-image      {file_id, scale?, sharpen?, quality?}
POST /tools/remove-background  {file_id, method?, tolerance?, background_colour?}
POST /tools/remove-watermark   {file_id, x, y, width, height, radius?, method?}
POST /tools/auto-enhance       {file_id, strength?, quality?}
POST /tools/denoise-image      {file_id, strength?, quality?}
POST /tools/compare-images     {left_file_id, right_file_id, left_label?, right_label?, quality?}

POST /tools/video-to-gif       {file_id, start?, duration?, fps?, width?,
                                max_colors?, dither?, loop?, reverse?, boomerang?}
POST /tools/trim-video         {file_id, start?, duration?}
POST /tools/compress-video     {file_id, crf?, max_width?}
POST /tools/convert-video      {file_id, format}       mp4|mov|mkv|webm|avi
POST /tools/extract-audio      {file_id, format}       mp3|wav|aac|m4a
POST /tools/merge-video        {file_ids}
POST /tools/video-frames       {file_id, times, width?}  JPEG data URLs, max 12, for previews
POST /tools/rotate-video       {file_id, angle}        90|180|270
POST /tools/crop-video         {file_id, x, y, width, height}
POST /tools/reverse-video      {file_id}
POST /tools/speed-video        {file_id, factor}       0.25-4.0
POST /tools/folder-to-zip      {entries: [{file_id, path}], output_filename?}
POST /tools/youtube-info       {url} -> {title, uploader, duration, thumbnail, filename, size_bytes, qualities: [{height, label, width, fps, hdr, estimated_bytes}], audio_kbps}
POST /tools/youtube-download   {url, height: 1080|720|480|360|240|144}  .mp4  (admins)
POST /tools/youtube-mp3        {url, kbps: 320|256|192|128 = 192}  .mp3
POST /tools/pinterest-info     {url} -> {title, uploader, duration, thumbnail, height, kind, width, direct_urls, filename, size_bytes}
POST /tools/pinterest-download {url}  video pin: .mp4, photo pin: .jpg
POST /tools/instagram-reels-info     {url} -> the same fields
POST /tools/instagram-reels-download {url}
POST /tools/instagram-post-info      {url} -> {title, uploader, duration, thumbnail, items[{kind, width, height}], direct_urls, filename, size_bytes}
POST /tools/instagram-post-download  {url}  one slide: .mp4 or .jpg, several: .zip
POST /tools/instagram-story-info     {url} -> the same fields as instagram-post-info  (admins)
POST /tools/instagram-story-download {url}  one video: .mp4, several: .zip  (admins)
POST /tools/threads-info             {url} -> the same fields as instagram-post-info, videos only
POST /tools/threads-download         {url}  one video: .mp4, several: .zip
```

### Results and health

```
GET /results/{id}/download[?preview=true]
    -> the PDF, image, GIF, video, audio or ZIP
       preview=true audits it as a view, not a download
GET /health -> {"status":"ok"}
```

Every tool response shares one shape:

```json
{"status": "completed", "result_id": "...", "filename": "...",
 "page_count": null, "file_count": null, "details": {}}
```

`page_count` is set for single PDFs, `file_count` for ZIPs, and `details`
carries tool-specific facts such as compression sizes or output resolution.

### Errors

| Status | Meaning |
|---|---|
| 400 | `ValidationError` — bad input, wrong file kind, unsupported codec, expired file |
| 401, 403 | hosted mode: not signed in, or not on the invite list. Answered before the body is read |
| 408, 413 | the upload stopped arriving, or the upload or request is too large |
| 429, 503 | too many requests or jobs from this user, or the server is busy. Try again shortly |
| 422 | schema violation. The handler returns only `type`, `loc` and `msg` — never the submitted value, because request bodies carry passwords |
| 500 | `OutputValidationError` — a processor produced an unusable file. The file is deleted; the response says nothing about internals |

---

## 7. The frontend

Next.js 16 App Router, React 19, TypeScript, Tailwind 4. Every page is static
(44 prerendered routes); all work happens through `fetch` to the API. There is
no server-side rendering of user content and no Next.js API route — the Python
service is the only backend.

### 7.1 Navigation model

Six hubs, chosen by **what you bring**, not what you get back:

| Route | Hub |
|---|---|
| `/` | landing - the choice between the hubs |
| `/pdf` | 14 PDF tools |
| `/images` | 13 image tools |
| `/videos` | 10 video tools |
| `/audio` | 10 audio tools, YouTube to MP3 among them |
| `/files` | 2 file tools |
| `/social` | 6 social downloaders: YouTube, Pinterest, Instagram Reels, Instagram Post, Instagram Story, Threads |
| `/<slug>` | one page per tool |

All of this is driven by a single registry,
[frontend/lib/tools.ts](frontend/lib/tools.ts). Each entry carries `slug`,
`title`, `description`, `category`, `domain`, `icon`, `available` and an
optional `isNew`. Nav, hub grids, category groupings, tile colours and the tool
page header all read from it — adding a tool means adding one entry, and
`available: false` hides a half-built vertical from the grid.

Eleven categories exist for grouping: Organize PDF, Optimize PDF, Convert to PDF,
Convert from PDF, Edit PDF, PDF Security, Image, Media, Audio, Files, Social.
Each tool belongs to one kind of file and wears its colour, so a card is identifiable by hue before its title is read.

### 7.2 Design system

Two stylesheets. [globals.css](frontend/app/globals.css) holds the base: paper,
panels (`.glass`), buttons, tiles and the drop box. [theme.css](frontend/app/theme.css)
holds the look every page shares with the homepage:

- **One colour per kind of file** - red for PDF, green for images, blue for video,
  orange for audio, purple for files, yellow for social. A page picks it with
  `data-domain` on `<main>`. `--fill` is the solid colour of buttons and the top
  band, `--accent` the same colour made readable as text, `--deep` the footer.
- **Mast** - the coloured top of each page with two silk ribbons and the page's drawing on paper.
- **Work sheet** - a tool's form, previews and button stand on one white `.work` panel.
- **Bands** - steps, questions and related tools under the tool.
- **Type** - Schibsted Grotesk for everything, Fraunces for the logo name, Geist Mono
  for numbers, all via `next/font/google`. This is the only build-time network fetch in the app.
- **Icons and logo** - tool icons are drawn like pen on paper, with a white mark on
  an ink badge; the logo is a red bull.

On the homepage the 3D models lean with the mouse and move with the scroll, but never turn round.

### 7.3 Shared components

| Component | Lines | Responsibility |
|---|---|---|
| `SingleFileTool` | 261 | the workhorse. Upload -> validate -> render controls -> run -> completed state. Most tool pages are a thin call to it |
| `ToolShell` | 44 | page frame: coloured top with links back, title, description and drawing |
| `UploadZone` | 112 | drag-and-drop plus file picker, with the accept list and hint text |
| `CompletedState` | 152 | download button (`DownloadButton`), inline preview for image/GIF results, the `details` table, Process another. Scrolls itself into view after a long form |
| `ErrorNote` | 21 | what went wrong, above the form of every tool. Scrolls itself into view (`lib/useBringIntoView.ts`, shared with `CompletedState`) |
| `home/McpSection` | 297 | the MCP server on an iPad: the set-up written line by line with Copy buttons, and an example in an AI app. Upright with two tabs on phones. Change the commands here when the yogan-toolz-mcp README changes |
| `HomeLink` | 24 | the site name in the header and footer: opens the homepage, or goes to its top when already there |
| `ToolGrid` | 194 | the hub grids, grouped by category, with tinted tiles |
| `Header` / `SiteFooter` | 174 / 91 | the floating bar with all tools, and the footer |
| `HubPage` / `Mast` / `Questions` | 32 / 44 / 35 | a hub page, the coloured top, the fold-out questions |
| `ImageCropper` | 285 | the drag-a-region picker used by Crop image and Remove watermark |
| `BeforeAfter` | 267 | slider comparison for the retouch tools |
| `ZoomableImage` | 228 | pan and zoom on a result |
| `PasswordField` | 94 | password entry with a show/hide toggle, wired to the in-memory store |
| `ui.tsx` | 223 | the control primitives: `Field`, `RadioRow`, `TextInput`, `Slider`, `Toggle`, `SubmitButton` |

### 7.4 The tool page contract

`SingleFileTool` takes a `controls` render prop that is **only called once a file
has validated server-side**. That is what enforces the "pages start empty" rule
structurally rather than by convention. The render prop receives:

- `file` — the validated `UploadedFile`, including `details` (resolution, duration, fps), so controls can bound themselves to the real file.
- `busy` — disables the form during a run.
- `run(payload)` — posts to the tool's endpoint.
- `inputUrl` — an object URL for the upload the browser already holds, so a tool can show the picture it is about to act on with no round-trip.

### 7.5 Client libraries

| Module | Purpose |
|---|---|
| [lib/api.ts](frontend/lib/api.ts) | typed client: `uploadFile`, `runTool`, `mergePdf`, `mergeVideos`, `socialVideoInfo`, `socialVideoDownload`, `downloadUrl`, `previewUrl`, and an `ApiError` that surfaces the server's `detail` |
| [lib/fastDownload.ts](frontend/lib/fastDownload.ts) | fetches a result in up to 64 pieces over 12 connections, because the hosted API's tunnel slows each connection and not the total. Off unless `NEXT_PUBLIC_DOWNLOAD_BASES` is set; `DownloadButton` falls back to the normal link when it fails. Also fetches Instagram files straight from Instagram's servers |
| [lib/zip.ts](frontend/lib/zip.ts) | packs a carousel into a ZIP in the browser, uncompressed |
| [lib/tools.ts](frontend/lib/tools.ts) | the registry described above |
| [lib/thumbnails.ts](frontend/lib/thumbnails.ts) | renders PDF page thumbnails with pdf.js **in the browser** — the file is already there, so previewing needs no upload round-trip. 180px wide, with a progress callback |
| [lib/useUpload.ts](frontend/lib/useUpload.ts) | one page's upload: progress, cancel and retry. `UploadStatus` draws it; `UploadZone` takes it as `upload` |
| [lib/localVideo.ts](frontend/lib/localVideo.ts) | opens, trims, compresses, converts and crops a video **in the browser**. Convert copies the picture and sound that already suit the format; MKV cannot store a rotation, so a phone's portrait video is re-encoded for it. Results are collected as Blobs, because one buffer took three times the file's size in memory. Returns null for what it cannot handle (AVI, HDR, no H.264 encoder, sound it can neither copy nor encode as AAC), and the file then goes to the API |
| [lib/useLocalVideo.ts](frontend/lib/useLocalVideo.ts) | one page's use of it: progress, cancel, and uploading after a failure. Trim video tries every file here. Compress, Convert and Crop video only those over the upload limit, because browsers' H.264 encoders need 2 to 5 times the bitrate of the server's x264 for the same quality |
| [lib/credentials.ts](frontend/lib/credentials.ts) | session-only password memory in a module-level variable. Deliberately **not** `localStorage` or `sessionStorage`, both of which write to disk and would leave a PDF password in the browser profile next to the files it opens. It dies on reload, tab close and "Forget" — that is the point, not a limitation |

### 7.6 Preview versus download

The UI renders image and GIF results inline using `previewUrl`, which sets
`?preview=true`. The backend audits that as `result.previewed`, never as a
download the user did not make. Only the explicit Download button produces
`result.downloaded`.

---

## 8. Testing

```bash
cd backend  && uv run pytest -q          # 736 passed
cd frontend && npm test                  # 27 passed, needs Node 22.18 or newer
cd frontend && npm run lint
cd frontend && npx tsc --noEmit
cd frontend && npm run build             # catches build-only failures
```

The default suite is **hermetic**: yt-dlp is replaced with fakes, so a plain
`pytest` run makes no network call. It needs no system packages either: the
HTML and EPUB to PDF tests skip themselves when Pango is missing.

| File | Tests | Covers |
|---|---|---|
| `test_youtube.py` | 54 | YouTube link forms and hostile links, plain watch link only, Deno handed over, stream picking (SDR, H.264, VP9, no m3u8 or DRC), nothing above 1080p, low qualities, live streams, readable errors, the earlier pick dropped, one lookup, quality check, MP3 encoding, endpoints |
| `test_threads.py` | 43 | Threads link forms and hostile links, redirects only to Threads, the right post out of the page, carousels, shared Instagram videos, no video, missing posts, size limits, one lookup, no other hosts, MP4 and ZIP endpoints |
| `test_admin_tools.py` | 49 | who counts as an admin (verified address, Google or GitHub, no domain entries), 403 for everyone else on the admin tools, Manage people (admins only, owners and yourself fixed, full addresses only, invite-only access, kept across restarts, unreadable file left alone), YouTube to MP3 open to every signed-in user, Story links, Story off without cookies, a private copy of the cookies per call, readable Story errors |
| `test_social_video.py` | 123 | per-platform URL allowlist, hostile URLs, short links, photo pins, post carousels, reel quality, reused lookups, direct files, sizes and lengths |
| `test_request_limits.py` | 76 | sign-in, size and stalled uploads checked before and while the body arrives, work limits, download size and time, giant pages, redaction whatever the page size, playlists, thumbnail hosts |
| `test_image_processors.py` | 48 | the ten image processors |
| `test_media_processors.py` | 49 | the ten video processors |
| `test_image_api.py` | 34 | image endpoints |
| `test_media_api.py` | 30 | video endpoints |
| `test_edit_convert_processors.py` | 26 | rotate, crop, watermark, page numbers, jpg-to-pdf |
| `test_edit_security_processors.py` | 21 | protect, unlock |
| `test_convert_processors.py` | 14 | pdf-to-image |
| `test_split_pdf_processor.py` | 15 | split modes |
| `test_optimize_processors.py` | 15 | compress, repair |
| `test_ocr_pdf_processor.py` | 19 | OCR PDF: text found, scan untouched, rotated pages placed where seen, skip rules, page cap, model checksum, no network |
| `test_ocr_pdf_api.py` | 4 | OCR PDF endpoint end to end |
| `test_page_tools_processors.py` | 14 | remove, extract, organize |
| `test_security_hardening.py` | 13 | file modes, redaction, audit coverage, no password leaks |
| others | 230 | hosted auth, large uploads, document tools, audio processors and API, folder to ZIP, compare images, merge, split, convert, edit APIs, workspace service |

Confidentiality is tested, not asserted:
[test_security_hardening.py](backend/tests/test_security_hardening.py) checks
documents are `0600`, filenames are redacted, every operation emits an audit
event, and no password reaches a log or a response.

---

## 9. Configuration

Backend settings read from the environment with a `YOGAN_` prefix
([backend/src/app/config.py](backend/src/app/config.py)):

| Variable | Default | Meaning |
|---|---|---|
| `YOGAN_WORKSPACE_ROOT` | `~/.local/share/yogan-toolz/workspace` | where uploads and results are written |
| `YOGAN_WORKSPACE_TTL_SECONDS` | `900` | idle time before purge |
| `YOGAN_MAX_UPLOAD_BYTES` | `104857600` | 100 MB upload cap. Set `NEXT_PUBLIC_MAX_UPLOAD_MB` on the frontend to match |
| `YOGAN_R2_ENDPOINT_URL`, `YOGAN_R2_BUCKET`, `YOGAN_R2_ACCESS_KEY_ID`, `YOGAN_R2_SECRET_ACCESS_KEY` | unset | Cloudflare R2 for videos over the upload cap. All four, or such videos are refused. Setup: [DEPLOY.md](DEPLOY.md) |
| `YOGAN_LARGE_VIDEO_MAX_BYTES` | `524288000` | 500 MB cap per video sent through R2. Set `NEXT_PUBLIC_LARGE_VIDEO_MAX_MB` on the frontend to match |
| `YOGAN_LARGE_VIDEO_TOOL_LIMITS` | `{"reverse-video": 104857600}` | tools with their own cap, by slug. Setting it replaces the default, so keep `reverse-video` in it |
| `YOGAN_MAX_PARALLEL_JOBS`, `YOGAN_MAX_PARALLEL_JOBS_PER_USER` | `4`, `2` | hosted mode: tools and downloads that run at the same time, in all and per user. Others wait up to 45 seconds, then are asked to try again |
| `YOGAN_CORS_ORIGINS` | `["http://localhost:3000"]` | allowed browser origins |
| `YOGAN_AUDIT_LOG_FILE` | `~/.local/share/yogan-toolz/audit.log` | audit trail, `0600` |
| `YOGAN_LOG_FILENAMES` | `false` | log real names instead of digests |
| `YOGAN_OCR_MAX_PAGES` | unset | most pages one OCR PDF run recognises. Unset: 30 in hosted mode, no limit self-hosted |

Frontend: `NEXT_PUBLIC_API_BASE`, default `http://localhost:8000`. Read at build
time as well as in dev, so rebuild after changing it.

There is no config file and no database. An untouched machine runs correctly.

---

## 10. Adding a tool

The order matters. Finish one tool completely before starting the next; do not
leave several half-built.

1. Processor in `backend/src/app/processors/<tool>.py`, subclassing
   `PDFProcessor`. Implement `_run` only, and return an `Outcome` describing
   what you wrote so the base class validates it for you.
2. Unit tests for the processor, including the failure paths.
3. Request schema in `schemas/`, endpoint in `api/v1/tools/`, router registered
   in `main.py`.
4. API tests.
5. Page at `frontend/app/<slug>/page.tsx`.
6. Entry in `frontend/lib/tools.ts` with `available: true` and the right
   `domain`.
7. Run the whole flow in a browser and **open the output file**. Never treat a
   `"status":"completed"` response as proof.

Pick the mature library for the operation rather than forcing everything through
one, and do not add a dependency if something already installed handles the job
reliably.

---

## 11. Future tools

Everything in section 11.1 is possible with what is **already installed** —
verified against the probes in section 2.3 and 2.4, not assumed. The exceptions
are entries whose library reads *to be chosen*: no installed library covers
them yet.

### 11.1 PDF

| Tool | What | Library |
|---|---|---|
| **Strip metadata** | drop `/Info` and XMP: author, producer, dates, edit history | pikepdf |
| **PDF to text** | one `.txt`, or a ZIP per page | pypdfium2 |
| **Extract images** | pull every embedded image into a ZIP | pikepdf |
| **Deskew / auto-rotate scan** | straighten skewed scans and turn sideways pages upright | to be chosen |
| **Grayscale PDF** | strip colour; shrinks print jobs substantially | pikepdf + Pillow |
| **N-up / booklet** | 2 or 4 pages per sheet | pypdf |
| **Change page size** | A4 to Letter and back, scaled not cropped | pypdf |
| **Split by bookmarks** | one PDF per top-level outline entry, ZIP out | pypdf |
| **Compare two PDFs** | text diff, output an annotated copy | pypdfium2 + difflib, reportlab + pypdf for the annotations |

### 11.2 Image

| Tool | What | Library |
|---|---|---|
| **Image to text (OCR)** | recognise the text in a picture and return it as `.txt`. The engine is now available: OCR PDF's `ocr_service` already reads a Pillow image | RapidOCR (installed) |
| **Blur / pixelate region** | faces, plates, ID numbers. Reuses the existing `ImageCropper` region picker | OpenCV |
| **Add watermark** | text or logo. Closes the asymmetry with Remove watermark. freetype2 and raqm are both present, so real font rendering and shaping work | Pillow |
| **Strip / view EXIF** | show GPS, camera and timestamp, then remove. Save already strips; this makes it visible and deliberate | Pillow |
| **Favicon generator** | one PNG to a multi-size `.ico` (16/32/48/256). ICO save confirmed | Pillow |
| **Images to animated GIF / WebP** | the inverse of Video to GIF. `save_all` confirmed for both | Pillow |
| **Manual colour adjust** | brightness, contrast, saturation, sharpness sliders. Auto enhance exists but offers no control | Pillow |
| **Filters** | grayscale, sepia, invert, posterize | Pillow |
| **Add border / frame** | solid or gradient margin | Pillow |
| **Split into tiles** | grid slice to a ZIP | Pillow |
| **Images to multi-page TIFF** | `save_all` confirmed | Pillow |

### 11.3 Video

All confirmed available in the bundled ffmpeg 9.0.2 static build.

| Tool | What | ffmpeg piece |
|---|---|---|
| **Extract frames** | every Nth frame to a ZIP. The obvious gap beside Video to GIF | `-vf fps=` |
| **Mute audio** | strip the track | `-an` |
| **Replace / add audio** | swap the track, or mix one in | `-map`, `amix` |
| **Normalize volume** | fix clips that are too quiet | `loudnorm` |
| **Add logo watermark** | PNG corner overlay with opacity. Text can use `drawtext`, present since the ffmpeg 9 upgrade | `overlay` |
| **Burn in subtitles** | upload an SRT alongside the video | `subtitles` (libass present) |
| **Stabilize** | two-pass shake removal | `vidstabdetect` + `vidstabtransform` |
| **Contact sheet** | a grid of thumbnails as one image | `tile` |
| **Side-by-side compare** | before and after in one file | `hstack`, `vstack` |
| **Fade in / out** | video and audio | `fade`, `acrossfade`, `xfade` |
| **Split into segments** | by duration or into N parts, ZIP out | `-f segment` |
| **GIF to MP4** | inverse of the existing tool; usually 10x smaller | `-i in.gif` |
| **Remove logo** | blur out a station bug | `delogo` |
| **Loop / change frame rate** | repeat N times, or retime to 24/30/60 | `loop`, `fps` |

### 11.4 Ideas that need a new dependency

Decide on these deliberately; do not drift into them.

| Idea | Cost | Assessment |
|---|---|---|
| HEIC input | `pillow-heif`, small wheel | Worth it. iPhone photos are currently rejected outright |
| QR / barcode generate and read | `qrcode`, or `pyzbar` + system `libzbar` | Cheap and popular |
| Cryptographic PDF signing | `pyhanko` + certificate handling | Real value, real support burden |
| PDF to Word / Excel | `pdf2docx` | Lossy on anything but simple layouts. It will generate complaints |
| AI upscale, AI background removal | `rembg` + ONNX models, hundreds of MB | Breaks the offline-install story. The current OpenCV versions are honest about what they are |
| Office to PDF | headless LibreOffice | Already cut once, deliberately. Leave it cut |

### 11.5 Recommended next five

None needs a new dependency, and all five are privacy tools - the same reason
the LLM tools were removed in the first place:

1. **Redact PDF** — the most-wanted tool the catalog lacks, and the one most often faked badly elsewhere.
2. **Blur / pixelate region (image)** — reuses the crop region picker already built.
3. **Image to text (OCR)** - the engine is now available: RapidOCR, installed for OCR PDF.
4. **Extract frames (video)** — smallest effort on the list, obvious gap.
5. **Strip metadata (PDF and image)** — two small tools, high perceived value.

### 11.6 Two structural improvements

**Audio is a half-domain.** Extract audio produces an MP3 that no other tool
accepts. Either add trim-audio, convert-audio and normalize-audio and give it a
hub, or leave extract as a deliberate terminal operation. The current middle is
the worst of both.

**Batch would multiply what already exists.** Only the merge tools take multiple
files. A generic "apply this tool to N files, get a ZIP" would add more value
than several new tools, and the ZIP output path plus `validate_archive_output`
are already built and tested.

---

## 12. Non-negotiables

Rules that hold regardless of what gets added.

- **Never report success before validating output.** The `PDFProcessor` base
  enforces it; do not bypass it by calling `_run` directly.
- **Never log passwords, keys or document contents.**
- **Never echo a submitted value in an error.** The custom
  `RequestValidationError` handler exists because FastAPI's default would leak a
  password. Do not remove it, and do not add a handler that reflects request
  bodies.
- **Unlock is not a cracker.** Wrong-password errors stay vague on purpose.
- **No `print()`.** Use `logging.getLogger(__name__)` with `extra={...}`.
- **Never use `filename`, `module`, `message`, `args` or `name` in `extra=`.**
  Python's `LogRecord` owns them and raises `KeyError` at runtime. The code uses
  `file` instead.
- **Log filenames through `file_label()`**, never raw.
- **Every tool page starts with upload only.** No controls until a file
  validates.
- **Do not bind to `0.0.0.0`.** There is no authentication, by design.
