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
