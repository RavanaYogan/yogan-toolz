import type { Metadata } from "next";

import { HOSTED, RETENTION_MINUTES, SITE_NAME, SITE_URL } from "@/lib/site";
import { PUBLIC_TOOLS, TOOLS, hiddenFromPublic } from "@/lib/tools";
import type { Tool } from "@/lib/tools";

/**
 * Search titles for the tools people actually search for. Each leads with the
 * exact query ("compress pdf") and stays under ~60 characters so Google shows it whole.
 */
const SEARCH_TITLES: Record<string, string> = {
  "compress-pdf": "Compress PDF Online Free: Reduce PDF File Size",
  "merge-pdf": "Merge PDF Online Free: Combine PDF Files",
  "split-pdf": "Split PDF Online Free: Separate PDF Pages",
  "remove-pages": "Delete PDF Pages Online Free",
  "extract-pages": "Extract Pages from PDF Online Free",
  "organize-pdf": "Organize PDF Pages Online: Reorder and Sort",
  "repair-pdf": "Repair PDF Online Free: Fix Corrupted PDF",
  "ocr-pdf": "OCR PDF Online Free: Make Scanned PDF Searchable",
  "jpg-to-pdf": "JPG to PDF Converter Online Free",
  "pdf-to-jpg": "PDF to JPG Converter Online Free",
  "rotate-pdf": "Rotate PDF Online Free: Turn PDF Pages",
  "page-numbers": "Add Page Numbers to PDF Online Free",
  "watermark-pdf": "Add Watermark to PDF Online Free",
  "crop-pdf": "Crop PDF Online Free: Trim PDF Margins",
  "unlock-pdf": "Unlock PDF Online Free: Remove PDF Password",
  "protect-pdf": "Password Protect PDF Online Free (AES-256)",
  "resize-image": "Resize Image Online Free: Change Image Size",
  "compress-image": "Compress Image Online Free: JPG, PNG, WebP",
  "convert-image": "Convert Image Online Free: JPG, PNG, WebP",
  "crop-image": "Crop Image Online Free",
  "rotate-flip-image": "Rotate and Flip Image Online Free",
  "upscale-image": "Upscale Image Online Free: Enlarge Photos",
  "remove-background": "Remove Background from Image Online Free",
  "remove-watermark": "Remove Watermark from Image Online Free",
  "auto-enhance": "Enhance Photo Quality Online Free",
  "compare-images": "Compare Two Images Side by Side Online",
  "denoise-image": "Denoise Image Online Free: Remove Photo Noise",
  "youtube-download": "YouTube Video Downloader: Save in 1080p, 720p or 480p",
  "youtube-mp3": "YouTube to MP3 Converter: Up to 320 kbps",
  "pinterest-download": "Pinterest Downloader: Save Pin Videos and Photos",
  "instagram-reels-download": "Instagram Reels Downloader: Save Reels as MP4",
  "instagram-post-download": "Instagram Photo and Post Downloader: Save Carousels",
  "instagram-story-download": "Instagram Story Downloader: Save Stories and Highlights",
  "threads-download": "Threads Video Downloader: Save as MP4",
  "video-to-gif": "Video to GIF Converter Online Free",
  "trim-video": "Trim Video Online Free: Cut Video Clips",
  "compress-video": "Compress Video Online Free: Reduce MP4 Size",
  "convert-video": "Convert Video Online Free: MP4, MOV, WebM",
  "extract-audio": "Extract Audio from Video Online: MP4 to MP3",
  "merge-video": "Merge Videos Online Free: Join Video Clips",
  "rotate-video": "Rotate Video Online Free",
  "crop-video": "Crop Video Online Free",
  "reverse-video": "Reverse Video Online Free",
  "speed-video": "Change Video Speed Online: Speed Up or Slow Down",
  "cut-audio": "MP3 Cutter Online Free: Cut Audio and Songs",
  "split-audio": "Split Audio Online Free: Split MP3 into Parts",
  "merge-audio": "Merge Audio Online Free: Join MP3 Files",
  "audio-volume": "Increase or Decrease Audio Volume Online",
  "fade-audio": "Fade In and Fade Out Audio Online Free",
  "audio-speed": "Change Audio Speed Online: Speed Up or Slow Down",
  "images-to-video": "Add Music to Photos: Images and Audio to Video",
  "replace-video-audio": "Replace Audio in Video Online Free",
  "add-audio-to-video": "Add Music to Video Online Free",
  "folder-to-zip": "Folder to ZIP Online Free: Zip a Folder",
  "files-to-zip": "Create ZIP File Online Free",
  "txt-to-pdf": "TXT to PDF Converter Online Free",
  "csv-to-pdf": "CSV to PDF Converter Online Free",
  "zip-to-pdf": "ZIP to PDF: Combine Images and PDFs in a ZIP",
  "pdf-to-ppt": "PDF to PPT Converter Online Free",
  "pdf-reader": "PDF Reader Online Free: View PDF in Browser",
  "flatten-pdf": "Flatten PDF Online Free: Lock Form Fields",
  "sign-pdf": "Sign PDF Online Free: Add Your Signature",
  "pdf-form-filler": "PDF Form Filler Online Free: Fill PDF Forms",
  "redact-pdf": "Redact PDF Online Free: Black Out Text for Good",
  "share-pdf": "Share PDF Online: 24-Hour Link, Then Deleted",
  "html-to-pdf": "HTML to PDF Converter Online Free",
  "epub-to-pdf": "EPUB to PDF Converter Online Free",
};

/** Extra phrasings people type for the same job. */
const EXTRA_KEYWORDS: Record<string, string[]> = {
  "compress-pdf": ["compress pdf", "reduce pdf size", "pdf compressor", "shrink pdf", "compress pdf to 100kb"],
  "merge-pdf": ["merge pdf", "combine pdf", "join pdf", "pdf merger"],
  "split-pdf": ["split pdf", "separate pdf pages", "pdf splitter"],
  "jpg-to-pdf": ["jpg to pdf", "image to pdf", "png to pdf", "photo to pdf"],
  "pdf-to-jpg": ["pdf to jpg", "pdf to image", "pdf to png", "convert pdf to jpg"],
  "unlock-pdf": ["unlock pdf", "remove pdf password", "pdf password remover"],
  "protect-pdf": ["protect pdf", "password protect pdf", "encrypt pdf", "lock pdf"],
  "watermark-pdf": ["edit pdf", "add watermark to pdf", "pdf watermark"],
  "page-numbers": ["edit pdf", "add page numbers to pdf", "number pdf pages"],
  "rotate-pdf": ["edit pdf", "rotate pdf", "rotate pdf pages"],
  "crop-pdf": ["edit pdf", "crop pdf", "trim pdf"],
  "remove-background": ["remove background", "background remover", "transparent background"],
  "compress-image": ["compress image", "reduce image size", "compress jpg", "compress png"],
  "video-to-gif": ["video to gif", "mp4 to gif", "gif maker"],
  "compress-video": ["compress video", "reduce video size", "compress mp4"],
  "organize-pdf": ["edit pdf", "reorder pdf pages", "rearrange pdf pages"],
  "remove-pages": ["edit pdf", "delete pdf pages", "remove pages from pdf"],
  "extract-pages": ["extract pdf pages", "save pdf pages separately"],
  "repair-pdf": ["repair pdf", "fix corrupted pdf", "recover pdf"],
  "ocr-pdf": ["ocr pdf", "searchable pdf", "make pdf searchable", "scanned pdf to text", "pdf text recognition"],
  "resize-image": ["resize image", "change image size", "image resizer", "resize photo"],
  "convert-image": ["convert image", "png to jpg", "jpg to png", "webp to jpg"],
  "crop-image": ["crop image", "crop photo online", "image cropper"],
  "upscale-image": ["upscale image", "increase image resolution", "enlarge image"],
  "remove-watermark": ["remove watermark", "watermark remover", "remove logo from photo"],
  "trim-video": ["trim video", "cut video", "video cutter"],
  "convert-video": ["convert video", "mov to mp4", "webm to mp4"],
  "extract-audio": ["extract audio", "mp4 to mp3", "video to mp3"],
  "merge-video": ["merge video", "join videos", "combine videos"],
  "cut-audio": ["mp3 cutter", "cut audio", "trim mp3", "audio cutter", "ringtone maker"],
  "split-audio": ["split audio", "split mp3", "audio splitter"],
  "merge-audio": ["merge audio", "join mp3", "combine audio files", "audio joiner"],
  "audio-volume": ["increase audio volume", "make mp3 louder", "decrease volume", "volume booster"],
  "fade-audio": ["fade in audio", "fade out mp3", "audio fade"],
  "audio-speed": ["speed up audio", "slow down audio", "change mp3 speed"],
  "images-to-video": ["add music to photo", "image to video with music", "photo slideshow with music"],
  "replace-video-audio": ["replace audio in video", "change video audio", "remove audio from video"],
  "add-audio-to-video": ["add music to video", "add audio to video", "add background music"],
  "folder-to-zip": ["zip folder", "folder to zip", "compress folder"],
  "txt-to-pdf": ["txt to pdf", "text to pdf", "convert notepad to pdf", "text file to pdf"],
  "csv-to-pdf": ["csv to pdf", "convert csv to pdf", "csv table to pdf", "spreadsheet to pdf"],
  "zip-to-pdf": ["zip to pdf", "convert zip to pdf", "images in zip to pdf", "combine zip into pdf"],
  "pdf-to-ppt": ["pdf to ppt", "pdf to powerpoint", "pdf to pptx", "convert pdf to slides"],
  "pdf-reader": ["pdf reader", "pdf viewer", "open pdf online", "view pdf in browser"],
  "flatten-pdf": ["flatten pdf", "flatten pdf form", "make pdf form not editable", "lock pdf fields"],
  "sign-pdf": ["sign pdf", "esign pdf", "add signature to pdf", "draw signature on pdf"],
  "pdf-form-filler": ["pdf form filler", "fill pdf form", "fill out pdf online", "fillable pdf"],
  "redact-pdf": ["redact pdf", "black out text in pdf", "remove sensitive information from pdf", "pdf redaction tool"],
  "share-pdf": ["share pdf", "pdf link", "share pdf online", "temporary pdf link"],
  "html-to-pdf": ["html to pdf", "convert html to pdf", "save web page as pdf", "html file to pdf"],
  "epub-to-pdf": ["epub to pdf", "convert epub to pdf", "ebook to pdf", "epub converter"],
  "youtube-download": ["youtube video downloader", "youtube 4k downloader", "download youtube video", "youtube to mp4", "youtube 1080p download", "youtube shorts downloader"],
  "youtube-mp3": ["youtube to mp3", "youtube mp3 converter", "youtube audio download", "youtube to mp3 320kbps"],
  "pinterest-download": ["pinterest video downloader", "download pinterest video", "save pinterest video", "pinterest to mp4", "pinterest image downloader", "download pinterest image"],
  "instagram-reels-download": ["instagram reels downloader", "download instagram reels", "save instagram reel", "reels to mp4"],
  "instagram-post-download": ["instagram photo downloader", "download instagram post", "instagram carousel downloader", "save instagram photos"],
  "instagram-story-download": ["instagram story downloader", "save instagram story", "instagram highlight downloader"],
  "threads-download": ["threads video downloader", "download threads video", "save threads video", "threads to mp4"],
};

/** "How to ..." wording for tools whose name is not already a verb phrase. */
const HOW_TO: Record<string, string> = {
  "jpg-to-pdf": "convert JPG to PDF",
  "pdf-to-jpg": "convert PDF to JPG",
  "ocr-pdf": "make a scanned PDF searchable",
  "rotate-flip-image": "rotate and flip an image",
  "auto-enhance": "enhance a photo",
  "youtube-download": "download a YouTube video in 1080p",
  "youtube-mp3": "save a YouTube video's sound as an MP3",
  "pinterest-download": "download a Pinterest video or photo",
  "instagram-reels-download": "download an Instagram Reel",
  "instagram-post-download": "download Instagram photos and posts",
  "instagram-story-download": "download an Instagram Story",
  "threads-download": "download a Threads video",
  "video-to-gif": "convert a video to GIF",
  "speed-video": "change video speed",
  "images-to-video": "turn images and audio into a video",
  "audio-volume": "change audio volume",
  "fade-audio": "fade audio in and out",
  "audio-speed": "change audio speed",
  "folder-to-zip": "zip a folder",
  "files-to-zip": "zip files",
  "txt-to-pdf": "convert TXT to PDF",
  "csv-to-pdf": "convert CSV to PDF",
  "zip-to-pdf": "convert a ZIP to PDF",
  "pdf-to-ppt": "convert PDF to PPT",
  "pdf-reader": "read a PDF",
  "sign-pdf": "sign a PDF",
  "pdf-form-filler": "fill in a PDF form",
  "redact-pdf": "redact a PDF",
  "share-pdf": "share a PDF with a link",
  "html-to-pdf": "convert HTML to PDF",
  "epub-to-pdf": "convert EPUB to PDF",
};

export function findTool(slug: string): Tool | undefined {
  return TOOLS.find((tool) => tool.slug === slug);
}

export function searchTitle(tool: Tool): string {
  return SEARCH_TITLES[tool.slug] ?? `${tool.title} Online Free`;
}

/** The task as a phrase that reads after "How to": "compress PDF", "convert a video to GIF". */
export function howTo(tool: Tool): string {
  return HOW_TO[tool.slug] ?? tool.title.charAt(0).toLowerCase() + tool.title.slice(1);
}

export function searchDescription(tool: Tool): string {
  const privacy = HOSTED
    ? `Private files, deleted after ${RETENTION_MINUTES} min.`
    : "Runs on your own machine, files never leave it.";
  return `${tool.description} Free, no watermark, no ads. ${privacy}`;
}

/** The site's share card, from app/opengraph-image.tsx. */
const SHARE_IMAGE = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: `${SITE_NAME}: free online PDF, image, video and audio tools`,
};

/**
 * Full metadata for one page. A page that sets openGraph replaces the layout's
 * whole openGraph block rather than merging with it, so every field is set here.
 */
export function pageMetadata({
  title,
  description,
  path,
  keywords,
}: {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
}): Metadata {
  return {
    title,
    description,
    ...(keywords ? { keywords } : {}),
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "en_US",
      title,
      description,
      url: path,
      images: [SHARE_IMAGE],
    },
    twitter: { card: "summary_large_image", title, description, images: [SHARE_IMAGE] },
  };
}

export function toolMetadata(slug: string): Metadata {
  const tool = findTool(slug);
  if (!tool) return {};
  return pageMetadata({
    title: searchTitle(tool),
    description: searchDescription(tool),
    path: `/${slug}`,
    keywords: [tool.title.toLowerCase(), ...(EXTRA_KEYWORDS[slug] ?? []), "free", "online", SITE_NAME],
  });
}

/** Tool metadata, kept out of search results when the tool is for admins only. */
export function toolPageMetadata(slug: string): Metadata {
  const tool = findTool(slug);
  const metadata = toolMetadata(slug);
  return tool && hiddenFromPublic(tool) ? { ...metadata, robots: { index: false, follow: false } } : metadata;
}

/**
 * Links under each tool: the rest of its category, then the same kind of file. The list starts
 * after the tool itself and wraps round, so every tool is linked from several others and not
 * only the first few of a long category.
 */
export function relatedTools(tool: Tool, limit = 6): Tool[] {
  const at = PUBLIC_TOOLS.indexOf(tool);
  const others = [...PUBLIC_TOOLS.slice(at + 1), ...PUBLIC_TOOLS.slice(0, Math.max(at, 0))];
  return [
    ...others.filter((other) => other.category === tool.category),
    ...others.filter((other) => other.domain === tool.domain && other.category !== tool.category),
  ].slice(0, limit);
}

/** Script-safe JSON-LD: `<` escaped so content can never close the script tag. */
export function jsonLd(data: unknown): { __html: string } {
  return { __html: JSON.stringify(data).replace(/</g, "\\u003c") };
}

export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path}`;
}
