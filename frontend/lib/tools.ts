import { DOODLES } from "@/components/Doodles";
import type { DoodleIcon } from "@/components/Doodles";
import { DOWNLOADS_ENABLED, HOSTED } from "@/lib/site";

export const CATEGORIES = [
  "Organize PDF",
  "Optimize PDF",
  "Convert to PDF",
  "Convert from PDF",
  "Edit PDF",
  "PDF Security",
  "Image",
  "Media",
  "Audio",
  "Files",
  "Social",
] as const;

export type Category = (typeof CATEGORIES)[number];

/**
 * Which hub a tool lives under. The nav splits the catalog by what you bring to
 * it, not by what comes out: JPG to PDF starts from images, so it belongs with
 * the image tools even though it writes a PDF.
 */
export const DOMAINS = ["pdf", "image", "video", "audio", "files", "social"] as const;

export type Domain = (typeof DOMAINS)[number];

export const DOMAIN_META: Record<
  Domain,
  { href: string; label: string; title: string; blurb: string }
> = {
  pdf: {
    href: "/pdf",
    label: "PDF",
    title: "PDF tools",
    blurb:
      "Merge, split, compress, convert, watermark, unlock, flatten and OCR documents.",
  },
  image: {
    href: "/images",
    label: "Images",
    title: "Image tools",
    blurb:
      "Resize, compress, retouch and convert pictures, and move between images and PDF pages.",
  },
  video: {
    href: "/videos",
    label: "Videos",
    title: "Video tools",
    blurb: "Trim, join, compress and convert clips, or turn them into a GIF for a chat or a document.",
  },
  audio: {
    href: "/audio",
    label: "Audio",
    title: "Audio tools",
    blurb: DOWNLOADS_ENABLED
      ? "Cut, join, fade, speed up and level any recording, set it to pictures and video, or save a YouTube video as MP3."
      : "Cut, join, fade, speed up and level any recording, or set it to pictures and video.",
  },
  files: {
    href: "/files",
    label: "Files",
    title: "File tools",
    blurb:
      "Pack files or whole folders into one archive, or turn text, CSV and ZIP files into a PDF.",
  },
  social: {
    href: "/social",
    label: "Social",
    title: "Social tools",
    blurb: "Save Threads videos, Pinterest pins, and Instagram Reels and posts.",
  },
};

export type Tool = {
  slug: string;
  title: string;
  description: string;
  category: Category;
  domain: Domain;
  /** Other hubs that also list the tool, for tools that sit between two. */
  alsoIn?: Domain[];
  icon: DoodleIcon;
  /** True only when the whole vertical ships: processor -> tests -> API -> page. */
  available: boolean;
  isNew?: boolean;
  /**
   * Only the admins the API names may use it. On the hosted site it is left out of
   * counts, search data and the sitemap, and lists show it to admins alone.
   */
  adminOnly?: boolean;
};

const ALL_TOOLS: Tool[] = [
  // --- Organize PDF ---
  {
    slug: "merge-pdf",
    title: "Merge PDF",
    description:
      "Combine PDFs in the order you want with the easiest PDF merger available.",
    category: "Organize PDF",
    domain: "pdf",
    icon: DOODLES["merge-pdf"],
    available: true,
  },
  {
    slug: "split-pdf",
    title: "Split PDF",
    description:
      "Separate one page or a whole set for easy conversion into independent PDF files.",
    category: "Organize PDF",
    domain: "pdf",
    icon: DOODLES["split-pdf"],
    available: true,
  },
  {
    slug: "remove-pages",
    title: "Remove pages",
    description: "Delete the pages you don't need and keep the rest in one PDF.",
    category: "Organize PDF",
    domain: "pdf",
    icon: DOODLES["remove-pages"],
    available: true,
  },
  {
    slug: "extract-pages",
    title: "Extract pages",
    description: "Pull selected pages out of a PDF into a brand new document.",
    category: "Organize PDF",
    domain: "pdf",
    icon: DOODLES["extract-pages"],
    available: true,
  },
  {
    slug: "organize-pdf",
    title: "Organize PDF",
    description:
      "Sort pages of your PDF however you like. Delete pages or add pages to your document.",
    category: "Organize PDF",
    domain: "pdf",
    icon: DOODLES["organize-pdf"],
    available: true,
  },

  // --- Optimize PDF ---
  {
    slug: "compress-pdf",
    title: "Compress PDF",
    description: "Reduce file size while optimizing for maximal PDF quality.",
    category: "Optimize PDF",
    domain: "pdf",
    icon: DOODLES["compress-pdf"],
    available: true,
  },
  {
    slug: "repair-pdf",
    title: "Repair PDF",
    description: "Repair a damaged PDF and recover data from a corrupt PDF.",
    category: "Optimize PDF",
    domain: "pdf",
    icon: DOODLES["repair-pdf"],
    available: true,
  },
  {
    slug: "ocr-pdf",
    title: "OCR PDF",
    description:
      "Make a scanned PDF searchable and copyable, with the scan itself left untouched.",
    category: "Optimize PDF",
    domain: "pdf",
    icon: DOODLES["ocr-pdf"],
    available: true,
    isNew: true,
  },


  // --- Image ---
  {
    slug: "resize-image",
    title: "Resize image",
    description: "Scale a picture to an exact size, or fit it inside a box.",
    category: "Image",
    domain: "image",
    icon: DOODLES["resize-image"],
    available: true,
    isNew: true,
  },
  {
    slug: "compress-image",
    title: "Compress image",
    description: "Cut a picture's file size down with a quality you choose.",
    category: "Image",
    domain: "image",
    icon: DOODLES["compress-image"],
    available: true,
    isNew: true,
  },
  {
    slug: "convert-image",
    title: "Convert image",
    description: "Move between JPG, PNG, WEBP, TIFF and BMP.",
    category: "Image",
    domain: "image",
    icon: DOODLES["convert-image"],
    available: true,
    isNew: true,
  },
  {
    slug: "crop-image",
    title: "Crop image",
    description: "Trim a picture down to the part that matters.",
    category: "Image",
    domain: "image",
    icon: DOODLES["crop-image"],
    available: true,
    isNew: true,
  },
  {
    slug: "rotate-flip-image",
    title: "Rotate & flip",
    description: "Turn a picture in quarter steps, or mirror it.",
    category: "Image",
    domain: "image",
    icon: DOODLES["rotate-flip-image"],
    available: true,
    isNew: true,
  },
  {
    slug: "upscale-image",
    title: "Upscale image",
    description: "Enlarge a picture 2x to 4x with Lanczos and edge sharpening.",
    category: "Image",
    domain: "image",
    icon: DOODLES["upscale-image"],
    available: true,
    isNew: true,
  },
  {
    slug: "remove-background",
    title: "Remove background",
    description: "Cut the subject out onto transparency, automatically or by colour.",
    category: "Image",
    domain: "image",
    icon: DOODLES["remove-background"],
    available: true,
    isNew: true,
  },
  {
    slug: "remove-watermark",
    title: "Remove watermark",
    description: "Mark a logo or caption and rebuild the pixels underneath.",
    category: "Image",
    domain: "image",
    icon: DOODLES["remove-watermark"],
    available: true,
    isNew: true,
  },
  {
    slug: "auto-enhance",
    title: "Auto enhance",
    description: "Even out contrast and lift colour on a flat photo.",
    category: "Image",
    domain: "image",
    icon: DOODLES["auto-enhance"],
    available: true,
    isNew: true,
  },
  {
    slug: "compare-images",
    title: "Compare images",
    description: "Put two images side by side, with your own small label on each.",
    category: "Image",
    domain: "image",
    icon: DOODLES["compare-images"],
    available: true,
    isNew: true,
  },
  {
    slug: "denoise-image",
    title: "Denoise image",
    description: "Clear sensor grain from a photo while keeping its edges.",
    category: "Image",
    domain: "image",
    icon: DOODLES["denoise-image"],
    available: true,
    isNew: true,
  },

  // --- Convert to PDF ---
  {
    slug: "jpg-to-pdf",
    title: "JPG to PDF",
    description:
      "Convert JPG images to PDF in seconds. Easily adjust orientation and margins.",
    category: "Convert to PDF",
    domain: "image",
    icon: DOODLES["jpg-to-pdf"],
    available: true,
  },

  {
    slug: "txt-to-pdf",
    title: "TXT to PDF",
    description:
      "Turn a plain text file into a clean PDF, with every line break kept.",
    category: "Convert to PDF",
    domain: "files",
    alsoIn: ["pdf"],
    icon: DOODLES["txt-to-pdf"],
    available: true,
    isNew: true,
  },
  {
    slug: "csv-to-pdf",
    title: "CSV to PDF",
    description:
      "Print a CSV spreadsheet as a tidy table, with the header on every page.",
    category: "Convert to PDF",
    domain: "files",
    alsoIn: ["pdf"],
    icon: DOODLES["csv-to-pdf"],
    available: true,
    isNew: true,
  },
  {
    slug: "zip-to-pdf",
    title: "ZIP to PDF",
    description:
      "Combine every image and PDF inside a ZIP into one PDF, in file-name order.",
    category: "Convert to PDF",
    domain: "files",
    alsoIn: ["pdf"],
    icon: DOODLES["zip-to-pdf"],
    available: true,
    isNew: true,
  },

  {
    slug: "html-to-pdf",
    title: "HTML to PDF",
    description:
      "Turn a saved web page or HTML file into a PDF, with its styles and layout.",
    category: "Convert to PDF",
    domain: "files",
    alsoIn: ["pdf"],
    icon: DOODLES["html-to-pdf"],
    available: true,
    isNew: true,
  },

  {
    slug: "epub-to-pdf",
    title: "EPUB to PDF",
    description:
      "Turn a DRM-free e-book into a PDF, chapters in reading order.",
    category: "Convert to PDF",
    domain: "files",
    alsoIn: ["pdf"],
    icon: DOODLES["epub-to-pdf"],
    available: true,
    isNew: true,
  },

  // --- Convert from PDF ---
  {
    slug: "pdf-to-jpg",
    title: "PDF to JPG",
    description: "Convert each PDF page into a JPG, or extract all images in a PDF.",
    category: "Convert from PDF",
    domain: "image",
    icon: DOODLES["pdf-to-jpg"],
    available: true,
  },

  {
    slug: "pdf-to-ppt",
    title: "PDF to PPT",
    description:
      "Turn each PDF page into a PowerPoint slide that looks exactly like the page.",
    category: "Convert from PDF",
    domain: "pdf",
    icon: DOODLES["pdf-to-ppt"],
    available: true,
    isNew: true,
  },

  // --- Edit PDF ---
  {
    slug: "rotate-pdf",
    title: "Rotate PDF",
    description: "Rotate your PDFs the way you need them, one page or all at once.",
    category: "Edit PDF",
    domain: "pdf",
    icon: DOODLES["rotate-pdf"],
    available: true,
  },
  {
    slug: "page-numbers",
    title: "Add page numbers",
    description:
      "Add page numbers into PDFs with ease. Choose your position and starting number.",
    category: "Edit PDF",
    domain: "pdf",
    icon: DOODLES["page-numbers"],
    available: true,
  },
  {
    slug: "watermark-pdf",
    title: "Add watermark",
    description:
      "Stamp text over your PDF. Choose the opacity, angle and size.",
    category: "Edit PDF",
    domain: "pdf",
    icon: DOODLES["watermark-pdf"],
    available: true,
  },
  {
    slug: "crop-pdf",
    title: "Crop PDF",
    description:
      "Crop the margins of a PDF, on one page or the whole document.",
    category: "Edit PDF",
    domain: "pdf",
    icon: DOODLES["crop-pdf"],
    available: true,
  },

  {
    slug: "pdf-reader",
    title: "PDF Reader",
    description:
      "Open and read a PDF right in your browser. The file never leaves your device.",
    category: "Edit PDF",
    domain: "pdf",
    icon: DOODLES["pdf-reader"],
    available: true,
    isNew: true,
  },

  {
    slug: "sign-pdf",
    title: "Sign PDF",
    description:
      "Draw, type or upload your signature and place it anywhere on the PDF.",
    category: "Edit PDF",
    domain: "pdf",
    icon: DOODLES["sign-pdf"],
    available: true,
    isNew: true,
  },

  {
    slug: "pdf-form-filler",
    title: "PDF Form Filler",
    description:
      "Fill in a PDF form's fields, tick boxes and options, then save or lock it.",
    category: "Edit PDF",
    domain: "pdf",
    icon: DOODLES["pdf-form-filler"],
    available: true,
    isNew: true,
  },

  // --- PDF Security ---
  {
    slug: "unlock-pdf",
    title: "Unlock PDF",
    description:
      "Remove PDF password security, giving you the freedom to use your PDFs as you want.",
    category: "PDF Security",
    domain: "pdf",
    icon: DOODLES["unlock-pdf"],
    available: true,
  },
  {
    slug: "protect-pdf",
    title: "Protect PDF",
    description:
      "Protect PDF files with a password. Encrypt PDF documents to prevent unauthorized access.",
    category: "PDF Security",
    domain: "pdf",
    icon: DOODLES["protect-pdf"],
    available: true,
  },

  {
    slug: "flatten-pdf",
    title: "Flatten PDF",
    description:
      "Bake form fields, comments and stamps into the pages so nobody can edit them.",
    category: "PDF Security",
    domain: "pdf",
    icon: DOODLES["flatten-pdf"],
    available: true,
    isNew: true,
  },

  {
    slug: "redact-pdf",
    title: "Redact PDF",
    description:
      "Black out names, numbers and areas for good, not just cover them.",
    category: "PDF Security",
    domain: "pdf",
    icon: DOODLES["redact-pdf"],
    available: true,
    isNew: true,
  },

  {
    slug: "share-pdf",
    title: "Share PDF",
    description:
      "Get a link anyone can open for 24 hours. Then the PDF is deleted.",
    category: "PDF Security",
    domain: "pdf",
    icon: DOODLES["share-pdf"],
    available: true,
    isNew: true,
  },

  // --- Social ---
  {
    slug: "youtube-download",
    title: "YouTube download",
    description:
      "Paste a YouTube link, pick 1080p, 720p, 480p or 360p, and save it as an MP4 with its sound.",
    category: "Social",
    domain: "social",
    icon: DOODLES["youtube-download"],
    available: true,
    isNew: true,
    adminOnly: true,
  },
  {
    slug: "pinterest-download",
    title: "Pinterest download",
    description:
      "Paste a pin link and save its video as an MP4, or its photo as a full-size JPG.",
    category: "Social",
    domain: "social",
    icon: DOODLES["pinterest-download"],
    available: true,
    isNew: true,
  },
  {
    slug: "instagram-reels-download",
    title: "Instagram Reels download",
    description:
      "Paste a public Reel link and save it as an MP4 with its sound, at full quality.",
    category: "Social",
    domain: "social",
    icon: DOODLES["instagram-reels-download"],
    available: true,
    isNew: true,
  },
  {
    slug: "instagram-post-download",
    title: "Instagram Post download",
    description:
      "Paste a public post link and save every photo and video in it, one file or a ZIP for a carousel.",
    category: "Social",
    domain: "social",
    icon: DOODLES["instagram-post-download"],
    available: true,
    isNew: true,
  },
  {
    slug: "instagram-story-download",
    title: "Instagram Story download",
    description:
      "Paste a Story or Highlight link and save its videos as MP4, one file or a ZIP for several.",
    category: "Social",
    domain: "social",
    icon: DOODLES["instagram-story-download"],
    available: true,
    isNew: true,
    adminOnly: true,
  },
  {
    slug: "threads-download",
    title: "Threads video download",
    description: "Paste a public Threads link and save its video as an MP4, or a ZIP when it has several.",
    category: "Social",
    domain: "social",
    icon: DOODLES["threads-download"],
    available: true,
    isNew: true,
  },
  {
    slug: "video-to-gif",
    title: "Video to GIF",
    description:
      "Turn any clip into a looping GIF. Trim it, set the frame rate, and boomerang it.",
    category: "Media",
    domain: "video",
    icon: DOODLES["video-to-gif"],
    available: true,
    isNew: true,
  },
  {
    slug: "trim-video",
    title: "Trim video",
    description: "Cut a clip down to the part you want, frame-accurate.",
    category: "Media",
    domain: "video",
    icon: DOODLES["trim-video"],
    available: true,
    isNew: true,
  },
  {
    slug: "compress-video",
    title: "Compress video",
    description: "Shrink a video's file size without wrecking the picture.",
    category: "Media",
    domain: "video",
    icon: DOODLES["compress-video"],
    available: true,
    isNew: true,
  },
  {
    slug: "convert-video",
    title: "Convert video",
    description: "Switch between MP4, WEBM, MOV, MKV and AVI.",
    category: "Media",
    domain: "video",
    icon: DOODLES["convert-video"],
    available: true,
    isNew: true,
  },
  {
    slug: "extract-audio",
    title: "Extract audio",
    description: "Pull the soundtrack out of a video as MP3, WAV, AAC or M4A.",
    category: "Media",
    domain: "video",
    alsoIn: ["audio"],
    icon: DOODLES["extract-audio"],
    available: true,
    isNew: true,
  },
  {
    slug: "merge-video",
    title: "Merge video",
    description: "Splice multiple clips into one, in the order you choose.",
    category: "Media",
    domain: "video",
    icon: DOODLES["merge-video"],
    available: true,
    isNew: true,
  },
  {
    slug: "rotate-video",
    title: "Rotate video",
    description: "Turn a sideways or upside-down clip the right way up.",
    category: "Media",
    domain: "video",
    icon: DOODLES["rotate-video"],
    available: true,
    isNew: true,
  },
  {
    slug: "crop-video",
    title: "Crop video",
    description: "Cut the frame down to the region that matters.",
    category: "Media",
    domain: "video",
    icon: DOODLES["crop-video"],
    available: true,
    isNew: true,
  },
  {
    slug: "reverse-video",
    title: "Reverse video",
    description: "Play a short clip backwards, sound included.",
    category: "Media",
    domain: "video",
    icon: DOODLES["reverse-video"],
    available: true,
    isNew: true,
  },
  {
    slug: "speed-video",
    title: "Speed control",
    description: "Speed a clip up or slow it down, from 0.25x to 4x.",
    category: "Media",
    domain: "video",
    icon: DOODLES["speed-video"],
    available: true,
    isNew: true,
  },

  // --- Audio ---
  {
    slug: "youtube-mp3",
    title: "YouTube to MP3",
    description: "Paste a YouTube link and save its sound as an MP3, from 128 to 320 kbps.",
    category: "Audio",
    domain: "audio",
    icon: DOODLES["youtube-mp3"],
    available: true,
    isNew: true,
  },
  {
    slug: "cut-audio",
    title: "Cut audio",
    description: "Keep just the part of a song or recording you want, in MP3, WAV, M4A or AAC.",
    category: "Audio",
    domain: "audio",
    icon: DOODLES["cut-audio"],
    available: true,
    isNew: true,
  },
  {
    slug: "split-audio",
    title: "Split audio",
    description: "Break a long recording into equal parts, or one part every few minutes.",
    category: "Audio",
    domain: "audio",
    icon: DOODLES["split-audio"],
    available: true,
    isNew: true,
  },
  {
    slug: "merge-audio",
    title: "Merge audio",
    description: "Join several songs or recordings into one file, in the order you choose.",
    category: "Audio",
    domain: "audio",
    icon: DOODLES["merge-audio"],
    available: true,
    isNew: true,
  },
  {
    slug: "audio-volume",
    title: "Change volume",
    description: "Make a recording louder or quieter, from 10% up to 400%.",
    category: "Audio",
    domain: "audio",
    icon: DOODLES["audio-volume"],
    available: true,
    isNew: true,
  },
  {
    slug: "fade-audio",
    title: "Fade in & out",
    description: "Ease a track in at the start and out at the end.",
    category: "Audio",
    domain: "audio",
    icon: DOODLES["fade-audio"],
    available: true,
    isNew: true,
  },
  {
    slug: "audio-speed",
    title: "Audio speed",
    description: "Speed audio up or slow it down, from 0.25x to 4x, without changing the pitch.",
    category: "Audio",
    domain: "audio",
    icon: DOODLES["audio-speed"],
    available: true,
    isNew: true,
  },
  {
    slug: "images-to-video",
    title: "Images + audio to video",
    description: "Set one or more pictures to a trimmed piece of music and get an MP4.",
    category: "Audio",
    domain: "audio",
    alsoIn: ["image", "video"],
    icon: DOODLES["images-to-video"],
    available: true,
    isNew: true,
  },
  {
    slug: "replace-video-audio",
    title: "Replace video audio",
    description: "Swap a video's sound for a new song or voice-over.",
    category: "Audio",
    domain: "audio",
    alsoIn: ["video"],
    icon: DOODLES["replace-video-audio"],
    available: true,
    isNew: true,
  },
  {
    slug: "add-audio-to-video",
    title: "Add audio to video",
    description: "Mix music into a video over its own sound, each at its own volume.",
    category: "Audio",
    domain: "audio",
    alsoIn: ["video"],
    icon: DOODLES["add-audio-to-video"],
    available: true,
    isNew: true,
  },

  // --- Files ---
  {
    slug: "folder-to-zip",
    title: "Folder to ZIP",
    description: "Zip a whole folder, subfolders included, with no size limit.",
    category: "Files",
    domain: "files",
    icon: DOODLES["folder-to-zip"],
    available: true,
    isNew: true,
  },
  {
    slug: "files-to-zip",
    title: "Files to ZIP",
    description: "Pick any files, of any type, and pack them into one ZIP.",
    category: "Files",
    domain: "files",
    icon: DOODLES["files-to-zip"],
    available: true,
    isNew: true,
  },
];

/** The networked downloaders, all switched off together on the hosted site. */
export const DOWNLOADER_SLUGS = new Set([
  "youtube-download",
  "youtube-mp3",
  "pinterest-download",
  "instagram-reels-download",
  "instagram-post-download",
  "instagram-story-download",
  "threads-download",
]);

/** Every tool this deployment offers. */
export const TOOLS: Tool[] = ALL_TOOLS.filter(
  (tool) => DOWNLOADS_ENABLED || !DOWNLOADER_SLUGS.has(tool.slug),
);

/** True for an admin tool on the hosted site. Self-hosted, whoever runs it is the admin. */
export function hiddenFromPublic(tool: Tool): boolean {
  return HOSTED && Boolean(tool.adminOnly);
}

/** The tools everyone can use: what counts, search data and the sitemap describe. */
export const PUBLIC_TOOLS: Tool[] = TOOLS.filter((tool) => !hiddenFromPublic(tool));

/** Every tool, admin tools included: menus mark those with `data-admin-only` so CSS hides them. */
export const TOOLS_BY_CATEGORY = CATEGORIES.map((category) => ({
  category,
  tools: TOOLS.filter((tool) => tool.category === category),
}));

/** A hub's tools; `withAdminTools` adds the admin tools, for lists that hide them by CSS. */
export function toolsInDomain(domain: Domain, withAdminTools = false): Tool[] {
  return (withAdminTools ? TOOLS : PUBLIC_TOOLS).filter(
    (tool) => tool.domain === domain || tool.alsoIn?.includes(domain),
  );
}

/** The hubs with at least one tool here, so a deployment without downloads shows no empty Social hub. */
export const LIVE_DOMAINS: Domain[] = DOMAINS.filter((domain) => toolsInDomain(domain).length > 0);
