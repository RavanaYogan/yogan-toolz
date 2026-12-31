# Runbook

Operational guide: setup, running, testing, adding tools, and troubleshooting.

## 1. Prerequisites

Everything below is needed on a machine that has never seen this repo. Nothing
else is: there is no database, no message broker, no cloud account, no API key.

| Requirement | Version tested | Needed for | Check |
|---|---|---|---|
| Python | 3.12 (3.12+ required) | backend | `python3 -V` |
| uv | 0.12 | backend deps and venv | `uv --version` |
| Node.js | 24 (>= 20.9 required by Next 16, >= 22.18 by `npm test`) | frontend | `node -v` |
| npm | 11 (ships with Node) | frontend deps | `npm -v` |

Install uv if it is missing (it also fetches a matching Python for you, so a box
without 3.12 still works):

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh     # or: pipx install uv
```

**No system packages are needed.** Every PDF library ships as a wheel:
`pikepdf` bundles `libqpdf` and `pypdfium2` bundles PDFium, so protect, unlock,
repair, compress and PDF to JPG all work on a bare machine.

**One exception: HTML to PDF and EPUB to PDF need the Pango text library**
(LGPL), which no wheel can ship. Linux desktops already have it; on a server run
`sudo apt install libpango-1.0-0 libpangoft2-1.0-0`, on macOS `brew install pango`.
The Docker image installs it, with Noto fonts for Tamil and other scripts. Without
it those two tools say so; everything else works.

**Do not install a system ffmpeg.** Every video tool, and the muxing step of
the Pinterest and Instagram downloaders, uses the static binary inside the `imageio-ffmpeg` wheel,
which is what the tests run against. A system copy is ignored.

**Do not install a system OpenCV either.** The five OpenCV-backed image tools
use `opencv-python-headless`, whose wheel bundles its own libraries and needs no
`libgl1`/`libglib2.0` GUI packages. That is why the headless build is pinned
rather than `opencv-python`.

### What gets installed for you

Nothing here needs a manual step; both package managers read a lockfile. This is
only so you know what is on the box and why.

Backend (`backend/pyproject.toml`, pinned by `backend/uv.lock`):

| Package | Why |
|---|---|
| `fastapi`, `uvicorn[standard]`, `python-multipart` | the HTTP API and file uploads |
| `pydantic-settings` | the `YOGAN_`-prefixed configuration |
| `pypdf` | merge, split, rotate, crop, remove/extract/organize pages; lays the page number and watermark overlays onto pages |
| `pikepdf` | protect, unlock, repair, Compress PDF structure and in-place image replacement (bundles libqpdf) |
| `pypdfium2` | rendering: PDF to JPG (Google PDFium, Apache-2.0 / BSD-3-Clause) |
| `reportlab` | draws the overlays for Add page numbers and Add watermark, and the signature on Sign PDF |
| `weasyprint` | HTML to PDF and EPUB to PDF (BSD). Needs the system Pango library; never fetches from the network or disk |
| `Pillow` | image encode/decode, JPG to PDF, PDF to JPG encoding, Compress PDF JPEG re-encoding, GIF output checks |
| `imageio-ffmpeg` | the video and audio tools and the social downloader mux; bundles a static ffmpeg 9.x |
| `opencv-python-headless` | Remove background, Remove watermark, Auto enhance, Denoise, Upscale sharpening; bundles its own libs, no system package |
| `numpy` | the array bridge between Pillow and OpenCV in `image_service`. Arrives with opencv anyway; declared because the code imports it directly |
| `rapidocr`, `onnxruntime` | OCR PDF: PP-OCR text detection and recognition on the CPU. Pip wheels only, no Tesseract; the English model is vendored in `backend/src/app/models/ocr` |
| `yt-dlp` | YouTube, Pinterest and Instagram download; with Threads, the only networked tools (section 13) |
| `pytest`, `httpx` | dev group: test runner and the API test client |

Everything else in `uv.lock` is transitive - `pydantic`, `starlette` and friends
arrive through the packages above. Do not install any of
them by hand.

Frontend (`frontend/package.json`, pinned by `frontend/package-lock.json`):

| Package | Why |
|---|---|
| `next`, `react`, `react-dom` | the app itself |
| `tailwindcss`, `@tailwindcss/postcss` | styling engine behind the glass design system |
| `lucide-react` | tool and UI icons |
| `pdfjs-dist` | client-side page thumbnails for the page-picker tools |
| `mediabunny` | trims video, and compresses, converts and crops large ones, in the browser |
| `typescript`, `eslint`, `eslint-config-next`, `@types/*` | dev only |

## 2. First-time setup

Three commands from a fresh clone:

```bash
cd backend && uv sync          # creates backend/.venv, installs runtime + dev deps
cd ../frontend && npm ci       # installs exactly what package-lock.json pins
cd .. && ./scripts/start.sh    # starts both halves
```

`uv sync` reads `pyproject.toml` and `uv.lock`, creates `backend/.venv` itself,
and downloads a Python 3.12 if the machine has none. Do not create a venv by
hand and do not `pip install` into it — that diverges from the lockfile.

If uv cannot be installed on the box, the pip path still works and installs the
same set:

```bash
cd backend
python3.12 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt   # runtime + pytest + httpx
```

Use `npm install` instead of `npm ci` only when you intend to update the lockfile.

npm 11 prints a warning that `sharp` and `unrs-resolver` have install scripts it
did not run. Leave it alone: the build and the app work without them, because
nothing here uses `next/image`. Approving them (`npm approve-scripts sharp`) is
optional and only matters if image optimisation is added later.

**The first frontend build needs network access.** `app/layout.tsx` pulls the
Geist fonts through `next/font/google`, which downloads them at build time and
caches them under `frontend/.next/cache`. An air-gapped machine will fail the
first `npm run dev` or `npm run build` on that fetch; copy a warm `.next/cache`
across, or swap the font import for a local one. Everything else — including all
document processing — is fully offline.

### Verify the install before trusting it

```bash
cd backend  && uv run pytest -q                 # expect: 736 passed
cd ../frontend && npx tsc --noEmit && npm run build
curl -s localhost:8000/health                   # expect: {"status":"ok"}
```

## 3. Run locally

One command starts both and stops both on Ctrl-C:

```bash
./scripts/start.sh
```

It refuses to start if a port is already taken, and waits for the API to answer
before pointing you at the UI. The two halves are useless apart: with the API
down the page still loads and every upload fails.

Or run them yourself, in two terminals.

```bash
# Terminal 1 — API on :8000
cd backend
.venv/bin/python -m uvicorn app.main:app --app-dir src --reload --port 8000

# Terminal 2 — web on :3000
cd frontend
npm run dev
```

Open http://localhost:3000. Check the API with `curl localhost:8000/health`
(expects `{"status":"ok"}`). Interactive API docs, on a local API only: http://localhost:8000/docs.

### When :3000 or :8000 is already taken

`start.sh` refuses to start rather than fight for a port. Free it, or run the two
halves by hand on different ports. The API only accepts browser origins it is
told about, so a moved web port must also be given to the API:

```bash
# API on :8000, told to trust a web server on :3001
YOGAN_CORS_ORIGINS='["http://localhost:3001"]' \
  backend/.venv/bin/python -m uvicorn app.main:app --app-dir backend/src --port 8000

# web on :3001
cd frontend && npm run dev -- -p 3001
```

Moving the *API* off :8000 instead needs the frontend pointed at it:
`NEXT_PUBLIC_API_BASE=http://localhost:8100 npm run dev`. It is read at build
time as well as in dev, so rebuild after changing it.

## 4. Configuration

Backend settings read from env with the `YOGAN_` prefix (`backend/src/app/config.py`):

| Variable | Default | Meaning |
|---|---|---|
| `YOGAN_WORKSPACE_ROOT` | `~/.local/share/yogan-toolz/workspace` | where uploads and results are written |
| `YOGAN_WORKSPACE_TTL_SECONDS` | `900` | idle time after which files are purged |
| `YOGAN_MAX_UPLOAD_BYTES` | `104857600` | 100 MB upload cap. Set `NEXT_PUBLIC_MAX_UPLOAD_MB` on the frontend to match |
| `YOGAN_R2_ENDPOINT_URL`, `YOGAN_R2_BUCKET`, `YOGAN_R2_ACCESS_KEY_ID`, `YOGAN_R2_SECRET_ACCESS_KEY` | unset | Cloudflare R2 for videos over the upload cap. All four, or such videos are refused. Setup: [DEPLOY.md](DEPLOY.md) |
| `YOGAN_PINTEREST_RELAY_URL`, `YOGAN_PINTEREST_RELAY_SECRET` | unset | the Cloudflare Worker that passes Pinterest videos on to the browser. Both, or they go through the API. Setup: [DEPLOY.md](DEPLOY.md) |
| `YOGAN_LARGE_VIDEO_MAX_BYTES` | `524288000` | 500 MB cap per video sent through R2. Set `NEXT_PUBLIC_LARGE_VIDEO_MAX_MB` on the frontend to match |
| `YOGAN_LARGE_VIDEO_TOOL_LIMITS` | `{"reverse-video": 104857600}` | tools with their own cap, by slug. Setting it replaces the default, so keep `reverse-video` in it |
| `YOGAN_MAX_PARALLEL_JOBS`, `YOGAN_MAX_PARALLEL_JOBS_PER_USER` | `4`, `2` | hosted mode: tools and downloads that run at the same time, in all and per user. Others wait up to 45 seconds, then are asked to try again |
| `YOGAN_CORS_ORIGINS` | `["http://localhost:3000"]` | allowed browser origins |
| `YOGAN_AUDIT_LOG_FILE` | `~/.local/share/yogan-toolz/audit.log` | JSON audit trail, created `0600` |
| `YOGAN_LOG_FILENAMES` | `false` | log real filenames instead of digests |
| `YOGAN_OCR_MAX_PAGES` | unset | most pages one OCR PDF run recognises. Unset: 30 in hosted mode, no limit self-hosted |

Frontend: `NEXT_PUBLIC_API_BASE` (default `http://localhost:8000`).

Uploaded and processed files are deleted once past the TTL by a purge loop that
runs every 5 minutes, plus once at startup. The TTL counts *idle* time: reading
a file resets its clock, so work in progress is never purged out from under you.
Abandoned files still expire on schedule.

## 5. Tests

```bash
cd backend  && uv run pytest                 # 736 processor + API tests pass
cd frontend && npm test && npm run lint && npx tsc --noEmit
cd frontend && npm run build                 # catches build-only failures
```

## 6. Manual smoke test

With both servers running:

```bash
A=$(curl -s -F "file=@a.pdf" localhost:8000/api/v1/files/upload | jq -r .file_id)
B=$(curl -s -F "file=@b.pdf" localhost:8000/api/v1/files/upload | jq -r .file_id)
R=$(curl -s -X POST localhost:8000/api/v1/tools/merge \
      -H 'Content-Type: application/json' \
      -d "{\"file_ids\":[\"$A\",\"$B\"]}" | jq -r .result_id)
curl -s -o merged.pdf localhost:8000/api/v1/results/$R/download
```

Confirm the result opens and has the combined page count. Never treat a
`"status":"completed"` response as proof — open the file.

The video path exercises the bundled ffmpeg, so it is worth running once on a new
machine:

```bash
V=$(curl -s -F "file=@clip.mp4" 'localhost:8000/api/v1/files/upload?kind=video' | jq -r .file_id)
R=$(curl -s -X POST localhost:8000/api/v1/tools/video-to-gif \
      -H 'Content-Type: application/json' \
      -d "{\"file_id\":\"$V\",\"duration\":2,\"fps\":12,\"width\":320}" | jq -r .result_id)
curl -s -o out.gif localhost:8000/api/v1/results/$R/download
```

Open `out.gif` and check it moves. A single-frame GIF would have been rejected by
output validation, so a file that plays is the proof.

## 7. Moving the project to another machine

The repo is the whole product. Copy it, install three things, run two package
managers, start it. No database to migrate, no config file to hand-edit, no
secrets to provision: settings are env vars with working defaults (section 4),
so an untouched machine runs correctly.

### 7.1 What the target machine needs before the code arrives

Install these three by hand. Nothing else is a prerequisite.

| Install | How | Needed for |
|---|---|---|
| **uv** (0.12+) | `curl -LsSf https://astral.sh/uv/install.sh \| sh` — or `pipx install uv` | every backend dependency, and the venv itself |
| **Python 3.12+** | not a separate step: `uv sync` downloads a matching interpreter if the box has none | the backend |
| **Node.js 20.9+ / npm** | `nvm install 24`, or the distro package | the frontend |

Explicitly **not** needed: any system package beyond Pango for HTML and EPUB to
PDF (see above). That covers ffmpeg,
OpenCV, qpdf (`pikepdf` bundles `libqpdf`) and PDFium (`pypdfium2` bundles it),
plus any database, any broker, any API key.

### 7.2 Everything uv installs, and why

`cd backend && uv sync` reads `pyproject.toml`, resolves against `uv.lock`,
creates `backend/.venv`, and installs the whole list below plus their transitive
dependencies. **You never install any of these by hand** — the table is here so
you know what landed on the box.

| Package | Installed by `uv sync` for |
|---|---|
| `fastapi` | the HTTP API |
| `uvicorn[standard]` | the ASGI server that runs it |
| `python-multipart` | multipart file uploads |
| `pydantic-settings` | the `YOGAN_`-prefixed configuration |
| `pypdf` | merge, split, rotate, crop, remove/extract/organize pages; merges the page number and watermark overlays |
| `pikepdf` | protect, unlock, repair, Compress PDF structure and image replacement - bundles `libqpdf` |
| `pypdfium2` | PDF to JPG rendering - bundles Google's PDFium (Apache-2.0 / BSD-3-Clause) |
| `reportlab` | draws the page number and watermark overlays |
| `Pillow` | image encode/decode; JPG to PDF, PDF to JPG encoding, Compress PDF re-encoding and the Pillow-backed image tools |
| `opencv-python-headless` | Remove background, Remove watermark, Auto enhance, Denoise, Upscale sharpening |
| `numpy` | the array bridge between Pillow and OpenCV in `image_service` |
| `rapidocr`, `onnxruntime` | OCR PDF text detection and recognition (Apache-2.0, MIT). The English recognition model is vendored in the repo, so nothing is downloaded at runtime |
| `imageio-ffmpeg` | the video and audio tools, plus the social downloader mux. Ships a static ffmpeg 9.x |
| `yt-dlp` | YouTube, Pinterest and Instagram download (section 13) |
| `pytest`, `httpx` | dev group, installed by default: the test suite and its API client |

Frontend, installed by `npm ci` from `package-lock.json`:

| Package | For |
|---|---|
| `next`, `react`, `react-dom` | the app |
| `tailwindcss`, `@tailwindcss/postcss` | the glass design system |
| `lucide-react` | tool and UI icons |
| `pdfjs-dist` | client-side page thumbnails in the page-picker tools |
| `typescript`, `eslint`, `eslint-config-next`, `@types/*` | dev only |

If uv genuinely cannot be installed, `backend/requirements.txt` mirrors the
runtime list and `requirements-dev.txt` adds the test tools — but that path
resolves versions fresh instead of using `uv.lock`, so it is the fallback, not
the route.

### 7.3 What travels and what does not

**Copy:** everything tracked in git. Both lockfiles (`backend/uv.lock`,
`frontend/package-lock.json`) are what make the other machine identical, so they
must travel.

**Do not copy** these; they are machine-specific and will break or mislead:

| Path | Why not |
|---|---|
| `backend/.venv/` | absolute paths and a platform-specific interpreter baked in. `uv sync` rebuilds it |
| `frontend/node_modules/` | native binaries built for the source machine. `npm ci` rebuilds it |
| `frontend/.next/`, `frontend/tsconfig.tsbuildinfo` | build output; stale artifacts produce confusing failures |
| `backend/__pycache__/`, `*.pyc`, `.pytest_cache/` | stale bytecode and test caches |
| `~/.local/share/yogan-toolz/` | not in the repo, but note it exists: the workspace and audit log are per-user data, never part of a transfer |

Two ways to make a clean copy. Over the network:

```bash
rsync -a --exclude .venv --exclude node_modules --exclude .next \
      --exclude __pycache__ --exclude .pytest_cache --exclude .git \
      YOGAN-Toolz/ user@other-machine:~/YOGAN-Toolz/
```

Or as an archive, when the transfer is a USB stick or an email:

```bash
cd ~/Documents
zip -r YOGAN-toolz.zip YOGAN-Toolz \
    -x '*/.git/*' '*/.venv/*' '*/node_modules/*' '*/.next/*' \
       '*/__pycache__/*' '*.pyc' '*/.pytest_cache/*' '*/tsconfig.tsbuildinfo'
```

### 7.4 Setup on the target machine, start to finish

```bash
unzip YOGAN-toolz.zip && cd YOGAN-Toolz     # or: cd ~/YOGAN-Toolz after rsync

cd backend && uv sync                       # builds .venv, installs the 7.2 list
cd ../frontend && npm ci                    # installs exactly what the lockfile pins
cd ..

cd backend && uv run pytest -q               # expect: 736 passed
cd ../frontend && npx tsc --noEmit && npm run build
cd .. && ./scripts/start.sh                  # http://localhost:3000
```

### 7.5 Network

Install time needs it for three things: uv fetching Python wheels, npm fetching
packages, and the first Next build fetching the Geist fonts through
`next/font/google`. An air-gapped box fails on that third one — copy a warm
`frontend/.next/cache` across, or swap the font import for a local file.

After install, the only tools that make outbound calls are the Pinterest and
Instagram downloaders, which contact those platforms while they run. Every
other tool processes files entirely offline - see section 13.

## 8. Adding a tool

Follow the order below. Finish one tool completely before starting the next;
do not leave several half-built.

1. Processor in `backend/src/app/processors/<tool>.py`, subclassing `PDFProcessor`.
   Implement `_run` only. Return the expected page count so the base class
   validates the output for you.
2. Unit tests for the processor, including the failure paths.
3. Request schema in `schemas/`, endpoint in `api/v1/tools/`, register the router
   in `main.py`.
4. API tests.
5. Page at `frontend/app/<slug>/page.tsx`.
6. Entry in `frontend/lib/tools.ts` with `available: true` and the `domain` that
   decides which hub it appears under (`pdf`, `image`, `video`, `audio`, `files`
   or `social`) - the domain is the file you bring the tool, not the file it
   returns.
7. Run the full workflow in a browser and open the output file.

### Library choice per tool

Pick the mature library for the operation rather than forcing everything through one.

| Operation | Library |
|---|---|
| Merge, Split, Rotate, Crop, Remove/Extract/Organize pages | `pypdf` |
| Protect, Unlock, Repair | `pikepdf` |
| Compress PDF | `pikepdf` (lossless qpdf structure pass); balanced/maximum also downsample 8-bit RGB/grey images to JPEG with `Pillow`, written back in place via `pikepdf` |
| PDF to JPG | `pypdfium2` renders (behind a module-level lock: PDFium is not thread-safe), `Pillow` encodes JPG/PNG/WEBP |
| OCR PDF | `pypdfium2` renders at 300 DPI (same lock), `rapidocr` on `onnxruntime` reads the lines, `reportlab` draws them as invisible text, `pypdf` merges the layer on |
| Add page numbers, Add watermark | `reportlab` draws a one-page overlay per target page, `pypdf` merges it on, via the shared `overlay_service` |
| Image encoding (WEBP) | `Pillow` |
| Video to GIF | `imageio-ffmpeg` (bundled static ffmpeg), two-pass palette |
| Trim, Compress, Convert, Extract audio, Merge, Rotate, Crop, Reverse, Speed control (video) | `imageio-ffmpeg` (bundled static ffmpeg), via the shared `ffmpeg_service` runner |
| Resize, Compress, Convert, Crop, Rotate & flip (image) | `Pillow`, via the shared `image_service` load/save helpers |
| Upscale sharpening, Auto enhance (CLAHE), Denoise (non-local means) | `OpenCV`, on an array bridged from Pillow by `image_service` |
| Remove background | `OpenCV` GrabCut (automatic) or colour distance (manual) |
| Remove watermark | `OpenCV` inpainting (Telea or Navier-Stokes) |
| Folder to ZIP | `zipfile` (stdlib), deflate |

Do not add a dependency if one already present handles the operation reliably.

## 9. Non-negotiables

- **Never report success before validating output.** The `PDFProcessor` base
  enforces this; do not bypass it by calling `_run` directly.
- **Never log passwords, API keys, or document contents.** `Protect PDF` and
  `Unlock PDF` take passwords — they must not appear in logs or error messages.
- **Never echo a submitted value in an error.** FastAPI's default 422 replays the
  offending input, which would leak a password. `main.py` installs a
  `RequestValidationError` handler that strips `input`/`ctx` and returns only the
  field location and message. Do not remove it, and do not add a handler that
  reflects request bodies.
- **Unlock is not a cracker.** It removes protection from a PDF the user can
  already open. Wrong-password errors stay vague on purpose — they must not
  confirm anything about the password.
- **No `print()`.** Use `logging.getLogger(__name__)` with `extra={...}`.
- **Reserved log keys.** `extra=` must not use `filename`, `module`, `message`,
  `args`, or `name` — Python's `LogRecord` owns them and raises `KeyError` at
  runtime. Use a different key, as the code does with `file`.
- **Log filenames through `file_label()`**, never raw. The formatter also scrubs
  any key named password/secret/token as a backstop.
- **Every tool page starts with upload only.** No controls until a file validates.

## 10. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `uv: command not found` | uv not installed | `curl -LsSf https://astral.sh/uv/install.sh \| sh`, then restart the shell |
| `No 'pyproject.toml' found` from `uv sync` | run from the repo root | run it from `backend/` |
| npm install fails on an engine check | Node older than 20.9 | install Node 20.9+ (24 is what this was tested on) |
| Build fails fetching fonts | no network on first build | see section 2: `next/font/google` downloads Geist once |
| Backend imports fail after a `git pull` | new dependency in the lockfile | `cd backend && uv sync` |
| Frontend behaves oddly after a pull | stale build output or deps | `rm -rf frontend/.next && npm ci` |
| `KeyError: "Attempt to overwrite 'filename' in LogRecord"` | reserved key in `extra=` | rename the key |
| Browser upload fails, API fine via curl | CORS | add the origin to `YOGAN_CORS_ORIGINS` |
| `File not found or expired.` | idle longer than the TTL | re-upload, or raise `YOGAN_WORKSPACE_TTL_SECONDS` |
| `Cannot reach the PDF service` | the API is not running | `./scripts/start.sh`, or start uvicorn per section 3 |
| `The video could not be converted.` | codec ffmpeg cannot decode, or a wedged encode | try a shorter clip, a smaller width, or re-encode the source to H.264 |
| Port 3000 taken by another project | e.g. a Grafana container | run the web half on another port and add that origin to `YOGAN_CORS_ORIGINS` |
| Uploads fail but the page loads | same: the API is down, the UI is not | the UI is static; it needs the API on :8000 |
| `ModuleNotFoundError: app` | running uvicorn without `--app-dir src` | add the flag |
| Frontend can't reach API | wrong base URL | set `NEXT_PUBLIC_API_BASE` |
| Stale page after a code change | an old dev server still holds :3000 | `ss -ltnp \| grep :3000`, then kill that PID |
| Ctrl+V does nothing on an upload page | focus is in a field, the file type is not accepted, or the browser blocks folder paste | click the page body first, paste a supported file, or drag and drop |

## 11. Reading the audit trail

Every operation lands in `~/.local/share/yogan-toolz/audit.log` as one JSON
object per line, owner-readable only.

```bash
# Everything that happened, newest last
python3 -c "
import json,sys
for line in open('$HOME/.local/share/yogan-toolz/audit.log'):
    r = json.loads(line)
    if r.get('event'):
        print(r['timestamp'], r['event'], r.get('operation',''), r.get('file',''))
"

# Failed password attempts only
grep unlock.rejected ~/.local/share/yogan-toolz/audit.log
```

Events: `upload.stored`, `tool.started`, `tool.completed`, `tool.failed`,
`protect.succeeded`, `unlock.succeeded`, `unlock.rejected`, `result.previewed`,
`result.downloaded`, `workspace.purged`.

`result.previewed` is the UI rendering an image or GIF result inline
(`?preview=true`). It is separated from `result.downloaded` on purpose: a
preview is not a download, and an audit trail that conflates them cannot answer
"what did this user actually take off the machine".

`file` is a digest of the filename, not the name. Set `YOGAN_LOG_FILENAMES=true`
if you accept real names in the log. Passwords never appear under any setting —
the formatter scrubs any key named password/secret/token as a backstop.

## 12. Current status

67 tools, all working end-to-end. The catalog is closed: every card does
something. Office conversions, Scan to PDF, and the LLM tools (AI Summarizer,
Translate) were removed — the last two because they would have sent documents to
a third-party API. OCR PDF and PDF to PDF/A were removed later, along with the
AGPL dependencies and system packages they relied on. OCR PDF has since returned
on a pip-only, permissive stack (RapidOCR and ONNX Runtime, no system packages)
and is served at `/ocr-pdf` again; `/pdf-to-pdfa` still redirects to `/pdf`.

| Tool | Verified behaviour |
|---|---|
| Merge PDF | 100 files -> one document; order respected |
| Split PDF | ranges -> one PDF; every-page / every-N -> ZIP |
| Remove pages | removing 2-4 of 8 leaves pages 1, 5, 6, 7, 8 |
| Extract pages | "1, 5-6" yields exactly those three pages |
| Organize PDF | drag-reorder and delete, verified by page labels |
| Compress PDF | 6.2 MB two-page 300 DPI scan -> 434 KB (93.2%) at balanced, 92 KB (98.6%) at maximum |
| Repair PDF | chopped xref table -> all 8 pages recovered |
| OCR PDF | upright scan + sideways scan (`/Rotate 90`) + born-digital page -> 2 of 3 pages recognised, every word read back by pypdf, scan images byte-identical |
| PDF to JPG | 1 page -> bare image; many -> ZIP; 300 DPI -> 2480x3509 px |
| Rotate PDF | /Rotate set per page; two 90 turns accumulate to 180 |
| Protect PDF | AES-256 verified (bits=256, aesv3, R=6); wrong password refused |
| Unlock PDF | encryption removed, pages intact; wrong password rejected |
| Add page numbers | position and start number honoured on every page |
| Add watermark | text stamped at the chosen opacity, angle and size |
| Crop PDF | margins trimmed on one page or the whole document |
| JPG to PDF | images ordered, oriented and margined into one PDF |
| Video to GIF | 4s 640x360 clip -> 320x180 boomerang GIF, 47 frames, 420 KB |
| Trim video | 3s clip trimmed to start=0.5s, length=1.0s -> 1.0s output |
| Compress video | 640x480 clip at CRF 32 -> 131 KB to 88 KB (32%) |
| Convert video | MP4 -> WEBM re-encodes to VP9 + Opus and plays back |
| Extract audio | video with a tone track -> playable MP3; a track-less video is rejected before encoding, not after |
| Merge video | two clips, one with no audio -> one clip, silence-padded to match, correct combined duration; matching clips -> stream copy, codec unchanged |
| Rotate video | 320x240 rotated 90 degrees -> 240x320 |
| Crop video | 320x240 cropped to 200x150 at (10,10) -> exactly 200x150 |
| Reverse video | 1.5s clip -> 1.5s clip playing end to front, audio included |
| Speed control | factor=2.0 halves duration; factor=0.25 quarters speed and quadruples duration |
| Folder to ZIP | 2 files at `project/readme.md` and `project/img/photo.jpg` -> ZIP with both, byte-identical |
| Resize image | 400x300 fit to width=200 -> 200x150, aspect ratio kept |
| Compress image | 600x400 JPEG at quality=30 -> under a third the size |
| Convert image | PNG -> WEBP; alpha flattened to white when converting to JPG/BMP |
| Crop image | 400x300 cropped to 150x120 at (50,40) -> exactly 150x120 |
| Rotate & flip | 90° clockwise swaps dimensions; verified against a marked corner pixel |
| Upscale image | 2x/3x/4x via Lanczos, multiplies both dimensions exactly, edge-sharpened |
| Remove background | colour method: border pixels -> alpha 0, subject -> alpha 255 |
| Remove watermark | a marked region is inpainted from its surroundings, source text gone |
| Auto enhance | CLAHE + autocontrast measurably widens a flat image's tonal range |
| Denoise image | non-local means measurably lowers pixel-to-pixel roughness |
| Compare images | 400x300 beside 200x600 -> 500x300 (right scaled to 100x300, no gap); labels sit top-left on the left image and top-right on the right, size unchanged |

Confidentiality is tested, not asserted: `tests/test_security_hardening.py`
asserts documents are `0600`, filenames are redacted, every operation emits an
audit event, and no password reaches a log or a response.

Nothing is pending. If you want another tool, add the vertical per section 8 and
flip `available` last.

## 13. YouTube, Pinterest, Instagram and Threads downloaders: the networked tools

Every other tool in this repo works on a file you already have. YouTube
download, YouTube to MP3, Pinterest download, Instagram Reels download,
Instagram Post download, Instagram Story download and Threads video download, in the Social hub at `/social` (YouTube to MP3 is in the Audio hub at `/audio`), fetch instead, which makes them the only exceptions to
the offline guarantee and worth understanding before you run or ship them.

### What they do and do not send

They **retrieve** from YouTube, Pinterest, Instagram and Threads. They upload nothing: no
document, no filename, no identifier of yours. The outbound traffic is the
metadata lookup, the preview thumbnail, and the media itself. Your IP address is
visible to the platform, as it would be visiting the site in a browser.

For Instagram and Threads, the visitor's browser fetches the preview and the files straight
from Instagram's servers, so Instagram sees the visitor's IP address too. That is
deliberate: the hosted API's tunnel is slow, and Instagram's servers are not. The
API makes the file itself only when that fails. For Pinterest, everything goes
through the API, with the preview inlined as a data URI. YouTube works the same
way as Pinterest: YouTube only sees the server's address.

YouTube hides its stream addresses behind a JavaScript puzzle. yt-dlp solves it
with the `yt-dlp-ejs` solver run by Deno; both come in with the Python packages
(`uv sync`), Deno as the official `deno` package. If Deno is missing, the log
says `youtube.no_js_runtime` and only low qualities appear. YouTube also asks
servers that make many requests to sign in; the tools say so and suggest trying
later. They never use cookies or an account.

Instagram Story download is the one exception: Instagram shows Stories only to
signed-in accounts, so it reads the cookies file at `YOGAN_INSTAGRAM_COOKIES_FILE`
(DEPLOY.md, "Admins and Instagram Stories"). That is why it is for admins only.
Use a spare Instagram account: automated use can get an account checkpointed.
When Instagram stops accepting the cookies, the tool says so; export them again.

### Why the URL is restricted

The endpoints take a URL from the browser and fetch it, which is a server-side
request forgery hole if left open - a caller could point it at
`169.254.169.254` or an internal host and read the response through the error
path. `social_video_service.validate_url` therefore checks the **parsed host**
against a per-platform allowlist, so neither `pinterest.com.evil.test` nor a raw
IP gets through, and yt-dlp runs with only that platform's extractor allowed.
`pin.it` share links are followed one redirect at a time, and every hop must
land back on a Pinterest host. `tests/test_social_video.py` asserts this against
a list of hostile URLs. Do not relax it into a substring check.

### Limits

| Guard | Value | Why |
|---|---|---|
| `MAX_DOWNLOAD_BYTES` | 1 GB, YouTube 4 GB | a long video would fill the workspace. Counted while the videos of a post arrive. An hour of YouTube at 1080p can pass 1 GB |
| `MAX_IMAGE_BYTES` | 50 MB | per photo |
| `NETWORK_TIMEOUT_SECONDS` | 30 | per-socket read timeout, so a stalled connection aborts |
| `LOOKUP_SECONDS`, `DOWNLOAD_SECONDS` | 60, 300 (YouTube 1800) | most time yt-dlp may take for one lookup or download. Short links, previews and photos come on top |
| `MAX_THUMBNAIL_BYTES` | 4 MB | past this it is not a thumbnail |
| Login, cookies | none, except Instagram Story download | public posts need no session; Stories use the operator's cookies file and are admin-only |

### Turning them off

One flag turns off all seven: `YOGAN_ENABLE_DOWNLOADS=false` on the API and
`NEXT_PUBLIC_ENABLE_DOWNLOADS=false` on the frontend. The old
`YOGAN_ENABLE_YOUTUBE` / `NEXT_PUBLIC_ENABLE_YOUTUBE` names are still read as a
fallback, so existing deployments keep their setting.

### Testing them

The suite is hermetic: yt-dlp is replaced with fakes, so `uv run pytest` makes
no network call.

### Legal position, stated plainly

Redistributing someone else's work infringes copyright. The tools are
appropriate for your own posts and content you have permission to keep. The UI
says so rather than burying it. Whether to use them is the operator's decision,
not this document's.
