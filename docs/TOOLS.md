# YOGAN-Toolz: the complete tool reference

67 tools across six hubs: **PDF**, **Images**, **Videos**, **Audio**, **Files**,
**Social**. No cloud, no API
keys, no telemetry, no account — the files you process never leave the computer
they were opened on.

Seven tools reach the internet by definition: **YouTube download**, **YouTube to
MP3**, **Pinterest download**, **Instagram Reels download**, **Instagram Post
download**, **Instagram Story download** and **Threads video download** fetch from those platforms. They send nothing of yours. Every other tool makes no network call at
all.

A tool lives on the hub for the file you *bring* it, not the file it returns:
JPG to PDF starts from images, so it sits under Images even though it writes a
PDF.

---

## How every tool behaves

These hold across the whole catalog, so they are stated once rather than
repeated in every entry.

- **The output is always verified.** Every result is reopened and checked
  before you are told it worked — a PDF must parse, an image must decode, a
  video must have a readable stream, a ZIP must not be corrupt. A file that
  fails is deleted rather than handed over, so "Processing complete" is never
  a claim about a file nobody opened.
- **A page starts empty.** Only the upload control shows until the file
  validates. The controls appear after, and are replaced by Download once the
  work is done.
- **Files expire.** Uploads and results are deleted after 15 minutes idle.
  Reading a file resets its clock, so work in progress is never purged out
  from under you.
- **Passwords are never stored.** Used once, never logged, never written to
  disk, never echoed back in an error. The browser holds them in memory only.
- **Filenames stay private.** The audit log records a digest, not the name.

| Term | Meaning |
|---|---|
| Page range | The `1-5, 8` syntax. Accepted anywhere a tool acts on selected pages. |
| Quality | Encoder quality, 1–100. Only affects lossy formats (JPEG, WEBP). |
| CRF | Constant Rate Factor. Lower is better quality and a bigger file. |

---

## PDF tools (19)

### Organize

| Tool | What it does | Options |
|---|---|---|
| **Merge PDF** | Combines several PDFs into one document. The order you arrange them in is the order they are joined. Refuses a password-protected input rather than silently dropping it. | 2–100 files, drag to reorder |
| **Split PDF** | Separates one PDF into others. Ranges give you a single PDF of the pages you named; the every-page and every-N modes give a ZIP. | Mode: ranges / every page / every N; page range; N |
| **Remove pages** | Deletes the pages you pick and keeps the rest in one PDF. | Page range |
| **Extract pages** | The inverse: pulls the pages you pick into a brand new document. | Page range |
| **Organize PDF** | Reorder and delete pages visually, with page thumbnails. The new order is applied exactly as arranged. | Drag to reorder, delete |

### Optimize

| Tool | What it does | Options |
|---|---|---|
| **Compress PDF** | Reduces file size by tidying the document structure losslessly. Balanced and maximum also shrink high-resolution photos and scans inside (balanced: above 200 DPI down to 150; maximum: above 120 DPI down to 96) and re-save them as JPEG. Plain colour and greyscale pictures are the ones touched; CMYK, indexed and specially encoded images are left as they are, and transparency is kept. Text stays sharp because it is never rasterised. | Level: low / balanced / maximum |
| **Repair PDF** | Recovers a damaged or corrupt PDF — a chopped cross-reference table, a truncated download. The only tool that accepts a file which fails the normal readable-PDF check, since that is the whole reason it needs repairing. | — |
| **OCR PDF** | Makes a scanned PDF searchable. Each scanned page is read and its text laid over the scan invisibly, so you can search, select and copy it; the scan itself is not changed, and turned pages are handled as you see them. Tuned for printed English and other Latin-script text; handwriting and other scripts come out poorly. Takes a few seconds per page, and a PDF that already has text on every page is turned away unless you choose to read every page. On the hosted site one run reads at most 30 pages. | Skip pages that already have text (on by default) |

### Convert

| Tool | What it does | Options |
|---|---|---|
| **JPG to PDF** | Lays images out as PDF pages, one per image. Honours EXIF rotation, so phone photos are not sideways. | 1–100 images, page size (auto/A4/Letter), orientation, margin |
| **PDF to JPG** | Renders each page to a raster image. One page comes back as a bare image; several come back zipped. | Format (JPG/PNG/WEBP), DPI 20–600, quality, page range |
| **PDF to PPT** | Makes a PowerPoint file with one slide per page, each slide a picture of its page, so it looks exactly like the PDF. Text on the slides is part of the picture and cannot be edited. The slide size follows the first page. | Up to 300 pages |

### Edit

| Tool | What it does | Options |
|---|---|---|
| **Rotate PDF** | Turns pages a quarter, half or three-quarter turn. Sets the page's rotation flag rather than re-rendering, so nothing is degraded and repeated turns accumulate. | 90 / 180 / 270, page range |
| **Add page numbers** | Stamps a number on each page at the corner or centre you choose, starting from any number. | Position, start number, font size 6–72, page range |
| **Add watermark** | Stamps text diagonally across pages at low opacity. | Text (≤120 chars), opacity 0.01–1.0, rotation ±180°, font size 6–200, page range |
| **Crop PDF** | Trims margins by moving the visible box inward from each edge. Applies to one page or the whole document. | Left / top / right / bottom in points, page range |
| **PDF Reader** | Opens a PDF in the browser with pdf.js, the engine Firefox uses. The file is never uploaded, so it works without signing in on the hosted site. Pages draw as you scroll to them. | Page jump, zoom 50–300% |
| **Sign PDF** | Places your signature on any page: draw it, type it in a handwriting font, or upload a picture of it. Click the page to place it, click again to move it, and copy it to every page in one go. | Size 8–60% of page width |
| **PDF Form Filler** | Reads a PDF form's fields and lets you fill them in: text, tick boxes, radio buttons and drop-downs. Lock the answers to print them into the page so nobody can change them. | Flatten on or off |

### Security

| Tool | What it does | Options |
|---|---|---|
| **Protect PDF** | Encrypts with AES-256, so the document cannot be opened without the password. | Password |
| **Unlock PDF** | Removes protection from a PDF you can already open, leaving the pages intact. **Not a cracker** — you must supply the password. Wrong-password errors stay deliberately vague so they confirm nothing. | Password |
| **Flatten PDF** | Bakes filled-in form fields, comments, highlights and stamps into the page, so they print as seen and can no longer be edited or removed. An annotation with no drawn appearance of its own is left in place and counted. | — |
| **Redact PDF** | Removes text for good. Draw boxes over anything, or list words and every match is found. Pages with a redaction are rebuilt as pictures, so the text under the black bar is truly gone; the document's title and author are dropped too. | Match case |
| **Share PDF** | Makes a link to your PDF that anyone can open in a browser, no account needed. It stops working after 24 hours, or as soon as you switch it off, and the file is then deleted. Needs sign-in on the hosted site. | Up to 25 MB, 10 live links |

---

## Image tools (11)

All ten show a **before-and-after** view of the result, and let you **zoom**
into the output — mouse wheel, drag to pan, or the ± buttons, up to 8x. The
comparison adapts to the tool: a draggable wipe when the picture keeps its
dimensions, two panes side by side when the tool changed them.

Uploads accept **JPG, PNG, WEBP, TIFF, BMP and HEIC**, up to 100 MB. An iPhone
HEIC or HEIF photo is turned into a JPEG on upload, so every tool takes it. EXIF
rotation is applied on load, so a photo tagged sideways is processed upright.

| Tool | What it does | Options |
|---|---|---|
| **Resize image** | Scales a picture. *Fit* treats your numbers as a bounding box and keeps the proportions; *Exact* forces both dimensions and will stretch the image. | Width and/or height 1–20000, mode, quality |
| **Compress image** | Re-encodes at a lower quality and drops metadata, then reports what it saved. PNG and BMP have no quality dial, so those are re-encoded as JPEG — or WEBP when the picture has transparency to preserve. | Quality 1–100 (default 75) |
| **Convert image** | Translates between formats. Transparency survives into PNG, WEBP and TIFF; converting to JPG or BMP composites it onto white rather than failing. | Target format, quality |
| **Crop image** | **Draw the area to keep directly on the picture** — drag to draw, drag inside to move, eight handles to resize, with rule-of-thirds guides and exact X/Y/W/H boxes for precision. | Region |
| **Rotate & flip** | Quarter-turns and mirroring. Both are lossless: pixels are moved, never resampled, so running this costs no sharpness. | Angle 0/90/180/270, flip none/horizontal/vertical |
| **Upscale image** | Enlarges 2x–4x with Lanczos resampling, then restores the edge contrast that any enlargement softens. **This is interpolation, not AI super-resolution** — it cannot invent detail the source never captured, so a small blurry photo comes back blurry and bigger. A learned upscaler would mean shipping model weights and downloading them on first use, which this app does not do. | Scale 2/3/4, sharpening on/off, quality. Output capped at 80 megapixels |
| **Remove background** | Cuts the subject out onto transparency, returning a PNG. *Automatic* runs GrabCut, which finds the subject itself and handles a busy background. *By colour* cuts everything within a tolerance of one backdrop colour — faster and cleaner on a flat studio shot, where there is no guessing to get wrong. | Method, tolerance 0–255, backdrop colour (defaults to the frame's border) |
| **Remove watermark** | **Mark the logo or caption on the picture** and the covered pixels are rebuilt from their surroundings by inpainting. Good over fairly even background; over busy detail the patch reads as a smear. Detail the watermark hid cannot be recovered — that information is not in the file. | Region, blend radius 1–30, method (Telea / Navier-Stokes). Region capped at half the frame |
| **Auto enhance** | The sequence you would apply by hand to a flat photo: even out contrast in local tiles first — so a bright sky cannot flatten a dark foreground the way one global curve would — then stretch the tonal range and lift colour and sharpness. | Strength 0.0–1.0 (default 0.6), quality |
| **Denoise image** | Removes sensor grain while keeping edges. Averages each pixel against similar-looking areas anywhere in the frame rather than its neighbours, so repeated texture is reinforced and random noise cancels. Slow on large pictures. | Strength 1–20, quality. Input capped at 40 megapixels |
| **Compare images** | Puts two images side by side for comparison. The taller one is scaled down to match the shorter, so neither is blurred by an upscale. Optional small label on each, in your own words, the left one in the top-left corner and the right one in the top-right, on a dark see-through pill that reads on any picture; a long label wraps. Plain English letters only for now. | Left and right labels (free text) |

---

## Video tools (10)

Uploads accept **MP4, MOV, WEBM, MKV, AVI** and anything else ffmpeg reads, up
to 100 MB. The upload is validated by actually decoding it, so a mislabelled or
truncated file fails immediately rather than halfway through a conversion. The
clip's duration, resolution and frame rate are read off the file and used to
bound each tool's controls.

| Tool | What it does | Options |
|---|---|---|
| **Video to GIF** | Turns a clip into a looping GIF. Encodes in two passes — one to build a palette from the frames actually being used, one to map them onto it — because a single-pass GIF falls back to a generic web palette that bands every gradient. | Trim, fps 1–50, width, colours 2–256, dithering, loop, reverse, boomerang. Clips capped at 60s |
| **Trim video** | Cuts a clip down to the part you want. Always re-encodes rather than stream-copying, because a copy can only cut on a keyframe, which would silently move the boundary you asked for. | Start, length |
| **Compress video** | Shrinks the file and reports what it saved. Driven by CRF rather than a fixed bitrate, so hard-to-compress frames get more bits and easy ones fewer. | Quality (CRF) 17–35, optional downscale |
| **Convert video** | Changes container and codecs. Each target gets the codec pair that plays back everywhere for that container, rather than always reaching for H.264 — an AVI with an AAC track is unplayable in the software people keep AVI around for. | MP4, MOV, MKV (H.264+AAC), WEBM (VP9+Opus), AVI (MPEG-4+MP3) |
| **Extract audio** | Pulls the soundtrack out as an audio file. Checks for an audio track first, so a silent video is refused up front instead of failing mid-encode. | MP3, WAV, AAC, M4A |
| **Merge video** | Splices clips into one. Each is letterboxed to the first clip's frame size and any clip without sound gets matching silence, because the joining filter needs identical stream layouts on every segment. | 2–20 clips, drag to reorder |
| **Rotate video** | Turns the picture a quarter, half or three-quarter turn clockwise. | 90 / 180 / 270 |
| **Crop video** | Cuts the frame down to a region. Dimensions are rounded to even numbers, which H.264 requires. | X, Y, width, height |
| **Reverse video** | Plays a clip end to front, audio included. Capped at 20 seconds because reversing needs every frame held in memory at once — trim a longer clip first. | — |
| **Speed control** | Speeds up or slows down. Audio pitch is preserved: changes beyond a factor of two are built by chaining smaller steps, since the tempo filter only accepts 0.5x–2.0x at a time. | Factor 0.25x–4x |

## Files

| Tool | What it does | Options |
|---|---|---|
| **Folder to ZIP** | Pick or drop a folder; every file inside, subfolders included, is zipped at its place in the folder. No size limit. Empty subfolders are left out, since browsers do not hand them over. | — |
| **Files to ZIP** | Pick any files, of any type and size, add more or remove some, and get one ZIP. Two files with the same name become `name.ext` and `name (2).ext`. | — |
| **TXT to PDF** | Lays a plain text file out on pages, keeping every line break and blank line; long lines wrap, and a form feed starts a new page. Reads UTF-8, UTF-16 and Windows text. Latin, Greek and Cyrillic print correctly; Tamil and other Indic scripts are not laid out correctly. | Font (sans/monospace), size, page size (A4/Letter); up to 5 MB |
| **CSV to PDF** | Draws a CSV as a table. The separator (comma, semicolon, tab or pipe) is detected, cells wrap inside their column, and the header row repeats on every page. | Header row on/off, orientation (auto turns landscape above 6 columns), page size; up to 20,000 rows and 40 columns |
| **ZIP to PDF** | Joins every image and PDF inside a ZIP into one PDF, in natural name order (page2 before page10), folders included. Other files, hidden files and macOS metadata are skipped; so is a password-protected PDF inside. | Up to 300 files, 500 MB unpacked |
| **HTML to PDF** | Turns a saved web page or HTML file into a PDF, keeping its styles and layout. Pictures embedded in the file are kept; links to other files or websites are never fetched. | Page size: as the page asks, A4, A5, Letter |
| **EPUB to PDF** | Turns a DRM-free e-book into a PDF, chapters in reading order with the book's own pictures and styles. Copy-protected books are refused. | Page size: A5, A4, Letter |

## Social (7)

Paste a link to a **public** post; no login and no cookies are used, except by
Instagram Story download, which signs in with the server owner's Instagram cookies.
On the hosted site, **YouTube download** and **Instagram Story download** are for
admins only (`YOGAN_ADMIN_EMAILS`); everyone signed in can use the rest. The link
must be on the platform's own hosts, and the preview is fetched by the server,
so your browser never contacts the platform. **These are the only tools here
that use the network.** Redistributing others' work infringes copyright, so save
your own posts or ones you have permission to keep.

| Tool | What it does | Options |
|---|---|---|
| **YouTube download** | Paste a video, Short or `youtu.be` link, pick a quality the video really has (1080p, 720p, 480p, 360p), and save an MP4 with its sound at exactly that quality. 1080p is the highest, also for a 4K video. It takes H.264, which plays everywhere. The normal version is taken before HDR. The saved file is re-opened and deleted if it is not at the quality picked. Playlists, channels and live streams are refused. | YouTube links only; 4 GB cap, 30 minutes |
| **YouTube to MP3** | Paste a YouTube link and save its sound as an MP3 tagged with the title and channel. YouTube's own sound is about 130 kbps, so 192 is the default. | 320, 256, 192 or 128 kbps |
| **Pinterest download** | Paste a pin link (or a `pin.it` share link) and save its video as an MP4, or its photo as a full-size JPG. The finished video is re-opened and deleted if it has no picture. | Pinterest links only; 1 GB cap |
| **Instagram Reels download** | Paste a public Reel link and save it as an MP4 with its sound, at full quality. | Instagram links only; 1 GB cap |
| **Instagram Post download** | Paste a public post link and save every photo and video in it: one slide comes back as an MP4 or JPG, a carousel as a ZIP in slide order. Stories are not supported, since they always need a login. | Instagram links only |
| **Instagram Story download** | Admins only. Paste a Story or Highlight link and save its videos as MP4, one file or a ZIP. Instagram shows Stories only to signed-in accounts, so the server uses its owner's exported cookies. Photo stories are skipped. | Instagram links only; 1 GB cap |
| **Threads video download** | Paste a public Threads link and save its video as an MP4, or a ZIP when the post has several. An Instagram video shared in the post works too. Photos are skipped. It saves the ready-made file Threads serves, usually 720p. | Threads links only; 1 GB cap |

---

## What is deliberately absent

The catalog is closed — every card on the grid does something, and nothing is
aspirational. Three things were removed rather than shipped:

- **AI Summarizer** and **Translate**, because they would have sent your
  documents to a third-party API. That is the one thing this app promises not
  to do.
- **Office conversions** and **Scan to PDF**, which needed a headless office
  suite and scanner drivers respectively — neither of which could be made to
  work reliably offline on every machine.

**PDF to PDF/A** shipped once and has since been retired. It depended on
AGPL-licensed components and system packages that every other tool manages
without. Old links to it now open the PDF hub. **OCR PDF** was retired with it
and has since returned, rebuilt on permissively licensed components that install
with the rest of the app and need nothing extra on the machine.

## Known limits, stated plainly

- **There is no authentication.** Anything running as your user can call the
  API, which is why it binds to localhost only. Do not expose it on `0.0.0.0`.
- **Deleted files are unlinked, not securely wiped.**
- **Upscale, Remove background and Remove watermark are classical algorithms,**
  not machine learning. They are good at what their entries describe and will
  not match a cloud service trained on millions of images. They also cost you
  nothing, work offline, and never see your pictures.
