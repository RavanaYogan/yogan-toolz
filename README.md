<h1 align="center">YOGAN-Toolz: free, private, self-hosted PDF, image, video and audio tools</h1>

<p align="center">
  <b>63 file tools in one app: merge, split, compress, OCR and protect PDFs, resize and upscale images,<br>
  trim videos to GIF, cut and join audio. Run it on your own computer and your files never leave it.</b>
</p>

<p align="center">
  <a href="https://yogan-toolz.vercel.app"><b>Live demo</b></a> ·
  <a href="#run-it-on-your-own-computer"><b>Self-host with Docker</b></a> ·
  <a href="#use-it-from-claude-cursor-and-other-ai-agents-mcp"><b>MCP server for AI agents</b></a> ·
  <a href="DOCUMENTATION.md"><b>Docs</b></a>
</p>

<p align="center">
  <a href="https://github.com/RavanaYogan/yogan-toolz/stargazers"><img src="https://img.shields.io/github/stars/RavanaYogan/yogan-toolz?style=social" alt="GitHub stars"></a>
  <a href="https://yogan-toolz.vercel.app"><img src="https://img.shields.io/website?url=https%3A%2F%2Fyogan-toolz.vercel.app&label=live%20site" alt="Live site status"></a>
  <a href="https://yogan-toolz.vercel.app"><img src="https://img.shields.io/badge/Try%20it-YOGAN--Toolz-c62828.svg" alt="Try YOGAN-Toolz online"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="License: MIT"></a>
  <a href="https://github.com/RavanaYogan/yogan-toolz/releases/latest"><img src="https://img.shields.io/github/v/release/RavanaYogan/yogan-toolz" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/Python-3.12%2B-blue.svg" alt="Python 3.12+">
  <img src="https://img.shields.io/badge/Next.js-16-black.svg" alt="Next.js 16">
  <a href="#run-it-on-your-own-computer"><img src="https://img.shields.io/badge/Docker-compose-2496ED.svg" alt="Docker"></a>
  <a href="https://pypi.org/project/yogan-toolz-mcp/"><img src="https://img.shields.io/pypi/v/yogan-toolz-mcp?label=MCP%20server" alt="YOGAN-Toolz MCP server on PyPI"></a>
</p>

<p align="center">
  <a href="https://yogan-toolz.vercel.app">
    <img src="docs/images/yogan-toolz-cover.svg" alt="YOGAN-Toolz: drop in a PDF, image, video, audio file or folder, pick one of 67 tools, download a checked result" width="100%">
  </a>
</p>

## What is YOGAN-Toolz?

YOGAN-Toolz is a free, open-source set of 67 PDF, image, video, audio and social tools. Merge, split, compress, convert,
watermark, protect and unlock PDFs, edit images, cut videos and audio in the browser, or run
the whole thing on your own computer so your files never leave it.

A private, self-hosted alternative to iLovePDF, Smallpdf and online file converters.

<p align="center">
  <img src="docs/images/yogan-toolz-demo.webp" width="640" alt="YOGAN-Toolz demo: 60+ tools in one place, cutting out a photo background, blacking out private words in a PDF, turning a clip into a looping GIF, and the MCP server for AI apps">
</p>

## Features

- **PDF tools (23):** Merge PDF, Split PDF, Remove pages, Extract pages, Organize PDF,
  Compress PDF, Repair PDF, OCR PDF (make scans searchable), Rotate PDF, Add page numbers, Add watermark, Crop PDF,
  Protect PDF (AES-256 password), Unlock PDF, Flatten PDF, PDF to JPG, JPG to PDF, PDF to PPT,
  PDF Reader (in the browser, nothing uploaded), Sign PDF, PDF Form Filler,
  Redact PDF (true removal, not a black box on top), Share PDF (24-hour link)
- **Image tools (11):** Resize, Compress, Convert (JPG, PNG, WebP, TIFF, BMP), Crop,
  Rotate and flip, Upscale, Remove background, Remove watermark, Auto enhance,
  Denoise, Compare images. iPhone HEIC photos are accepted everywhere and turned
  into JPEG on upload.
- **Video tools (10):** Video to GIF, Trim, Compress, Convert (MP4, MOV, MKV, WebM,
  AVI), Extract audio (MP3, WAV, AAC, M4A), Merge, Rotate, Crop, Reverse, Speed
  control
- **Audio tools (10):** YouTube to MP3 (128 to 320 kbps), MP3 cutter, Split, Merge,
  Volume up or down, Fade in and out, Speed up or slow down, Images plus audio to
  video, Replace video audio, Add audio to video. Works with MP3, WAV, M4A, AAC, FLAC, OGG and more
- **File tools (7):** Folder to ZIP, Files to ZIP, TXT to PDF, CSV to PDF, ZIP to PDF,
  HTML to PDF, EPUB to PDF
- **Social tools (6):** YouTube download (1080p, 720p, 480p or 360p),
  Pinterest download (videos and photos),
  Instagram Reels download, Instagram Post download (photos, videos and carousels),
  Instagram Story download (Stories and Highlights), Threads video download. On the hosted site, YouTube
  download and Instagram Story download are for admins only
- **Private by design:** when you run it yourself, every file is processed on your
  machine. No account, no cloud, no tracking. Files are deleted automatically after
  15 minutes idle.
- **Every output checked:** each result is reopened and validated before you can
  download it, so you never get a broken file.
- **No watermarks, no daily limits:** the output is yours, as many times as you like.
- **Simple to use:** drag and drop or paste a file, pick the options, download.
- **Built on proven libraries:** pypdf, pikepdf (qpdf), PDFium, pdf.js, reportlab,
  python-pptx, WeasyPrint, Pillow, OpenCV, ffmpeg, and RapidOCR on ONNX Runtime for OCR.

### Coming soon

PDF to text, EXIF viewer, extract video frames, burn-in subtitles and
more. See the [roadmap](DOCUMENTATION.md#11-future-tools).

## Getting started

### Use it online

Open [YOGAN-Toolz](https://yogan-toolz.vercel.app), sign in with Google, pick a tool and
drop in your file.

### Run it on your own computer

All you need is [Docker](https://docs.docker.com/get-docker/):

```bash
git clone https://github.com/RavanaYogan/yogan-toolz.git
cd yogan-toolz
docker compose up -d --build
```

Open http://localhost:3000. Stop it with `docker compose down`. It is reachable from
your computer only, and works offline (apart from the Pinterest and Instagram downloaders).

Prefer running it without Docker? Follow [RUNBOOK.md](RUNBOOK.md).

### Use it from Claude, Cursor and other AI agents (MCP)

The same tools are available to AI agents through
[yogan-toolz-mcp](https://github.com/RavanaYogan/yogan-toolz-mcp), an MCP (Model Context
Protocol) server on [PyPI](https://pypi.org/project/yogan-toolz-mcp/). Ask your agent to
"compress this PDF" or "turn this clip into a GIF" and it runs the tool on your own
computer. No Docker, no upload, nothing to host. It needs [uv](https://docs.astral.sh/uv/).

Claude Code:

```bash
claude mcp add yogan-toolz --scope user -- uvx yogan-toolz-mcp
```

Claude Desktop, Cursor, VS Code and other MCP clients use this server entry:

```json
{
  "mcpServers": {
    "yogan-toolz": {
      "command": "uvx",
      "args": ["yogan-toolz-mcp"]
    }
  }
}
```

The [yogan-toolz-mcp README](https://github.com/RavanaYogan/yogan-toolz-mcp#readme) has the
setup for each client, the full tool list and an optional folder allowlist.

## Documentation

- [RUNBOOK.md](RUNBOOK.md): install, run, troubleshoot and add a new tool
- [DOCUMENTATION.md](DOCUMENTATION.md): how every tool works and what it is built from
- [DEPLOY.md](DEPLOY.md): publish your own copy as a website with sign-in

## Get help and support

Found a bug or want a tool? [Open an issue](https://github.com/RavanaYogan/yogan-toolz/issues).
Found a security problem? Report it privately as described in [SECURITY.md](SECURITY.md).

## Contributing

Contributions are welcome: bug fixes, tests, docs and new tools. Read
[CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md), then
open a pull request.

Improved it in your own fork? Please send the change back here as a pull request, so
everyone benefits.

## License

YOGAN-Toolz is released under the [MIT License](LICENSE).
Copyright (c) 2026 [Ravana Yogan](https://github.com/RavanaYogan).

You may use, modify and share it, including commercially, **as long as the copyright
notice and the license text are kept** in every copy.

**Credit is required.** If you clone, fork, host or build on this project, credit it
visibly, for example in your README, about page or footer:

```markdown
Based on [YOGAN-Toolz](https://github.com/RavanaYogan/yogan-toolz) by
[Ravana Yogan](https://github.com/RavanaYogan), MIT License.
```

Third-party components keep their own licenses. No Python dependency is AGPL or GPL.
OCR PDF uses RapidOCR (Apache-2.0), ONNX Runtime (MIT) and PaddleOCR PP-OCR models
(Apache-2.0); the vendored recognition model's license and source are in
[backend/src/app/models/ocr](backend/src/app/models/ocr).
The video tools run the static ffmpeg binary shipped by `imageio-ffmpeg` (a GPL-3.0
build) as a separate program; it is not linked into this code.

Citation metadata is in [CITATION.cff](CITATION.cff).

## Support the project

If YOGAN-Toolz saved you a trip to an upload-your-file website, please
[star the repo](https://github.com/RavanaYogan/yogan-toolz/stargazers) so others can find it,
and [follow @RavanaYogan](https://github.com/RavanaYogan) for new tools and releases.

## More from Ravana Yogan

- [Notch Island for Linux](https://github.com/RavanaYogan/notch-island): Dynamic Island-style notch for GNOME
- [Notch Island for Windows](https://github.com/RavanaYogan/notch-island-windows): the same notch for Windows 10 and 11
- [yogan-toolz-mcp](https://github.com/RavanaYogan/yogan-toolz-mcp): 50 local file tools for any MCP client
- [AI Email Assistant](https://github.com/RavanaYogan/email-assistant-summarizer): CrewAI agents that triage Gmail and draft replies
- [Kumbha](https://github.com/RavanaYogan/kumbha): offline voice assistant for Windows
- [Nyabagam](https://github.com/RavanaYogan/nyabagam): local-first diary that answers questions about your past
- Portfolio: [ravanayogan.github.io](https://ravanayogan.github.io/)
