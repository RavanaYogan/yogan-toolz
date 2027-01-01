/** Which tool saves from a pasted link. First match wins. */
const LINKS: [RegExp, string][] = [
  [/instagram\.com\/([\w.]+\/)?reels?\//i, "instagram-reels-download"],
  [/instagram\.com\/([\w.]+\/)?p\//i, "instagram-post-download"],
  [/(^|[/.])(pinterest\.|pin\.it\/)/i, "pinterest-download"],
  [/(^|[/.])threads\.(net|com)\//i, "threads-download"],
  [/(^|[/.])(youtube\.com|youtu\.be)\//i, "youtube-mp3"],
];

export function toolForLink(link: string): string | null {
  return LINKS.find(([pattern]) => pattern.test(link.trim()))?.[1] ?? null;
}

/** Which tools fit a file, best known first. Read from its type, or its name when the browser gives no type. */
const FILES: [RegExp, string[]][] = [
  [/pdf$/i, ["compress-pdf", "merge-pdf", "sign-pdf", "redact-pdf", "split-pdf", "pdf-to-jpg"]],
  [
    /^image\/|\.(heic|heif|jpe?g|png|webp|tiff?|bmp)$/i,
    ["remove-background", "auto-enhance", "crop-image", "compress-image", "resize-image", "jpg-to-pdf"],
  ],
  [
    /^video\/|\.(mp4|mkv|mov|avi|webm)$/i,
    ["trim-video", "compress-video", "video-to-gif", "convert-video", "extract-audio", "reverse-video"],
  ],
  [
    /^audio\/|\.(mp3|wav|m4a|aac|flac|ogg)$/i,
    ["cut-audio", "audio-volume", "merge-audio", "fade-audio", "audio-speed", "images-to-video"],
  ],
  [/csv$/i, ["csv-to-pdf", "files-to-zip"]],
  [/epub(\+zip)?$/i, ["epub-to-pdf", "files-to-zip"]],
  [/zip(-compressed)?$/i, ["zip-to-pdf"]],
  [/html?$/i, ["html-to-pdf", "files-to-zip"]],
  [/^text\/plain$|\.txt$/i, ["txt-to-pdf", "files-to-zip"]],
];

export function toolsForFile(file: { name: string; type: string }): string[] {
  return FILES.find(([pattern]) => pattern.test(file.type) || pattern.test(file.name))?.[1] ?? ["files-to-zip"];
}
