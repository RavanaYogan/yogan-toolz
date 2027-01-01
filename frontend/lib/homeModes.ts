import { DOWNLOADS_ENABLED, HOSTED, INVITE_ONLY, RETENTION_MINUTES } from "./site";
import { DOMAIN_META, PUBLIC_TOOLS, toolsInDomain } from "./tools";
import type { Domain } from "./tools";

/** The homepage story has one version per kind of file. The visitor switches between them. */
export type ModeId = "pdf" | "images" | "videos" | "social";

export type Chapter = { title: string; text: string; link?: { label: string; href: string } };

export type Mode = {
  id: ModeId;
  name: string;
  /** The pen colour, the text on it, and the same colour dark enough for links on paper. */
  ink: string;
  on: string;
  link: string;
  /** Backgrounds for the working chapters and for the dark ones. */
  paper: string;
  deep: string;
  tick: string;
  /** The two ribbons on the first screen. */
  rib: [string, string];
  /** What the first screen says in plain search words. */
  kicker: string;
  hub: { label: string; href: string };
  chapters: Chapter[];
};

function tool(slug: string): Chapter["link"] {
  const found = PUBLIC_TOOLS.find((entry) => entry.slug === slug);
  return found && { label: found.title, href: `/${slug}` };
}

/** "and 22 more", counted from the catalog so it never goes stale. */
function more(domain: Domain, named: number): string {
  return `and ${toolsInDomain(domain).length - named} more`;
}

const REAL_APP = "Now the real app";

const PDF: Mode = {
  id: "pdf",
  name: "PDF",
  ink: "#c62828",
  on: "#ffffff",
  link: "#c62828",
  paper: "#f1e1e1",
  deep: "#4f1012",
  tick: "#c62828",
  rib: ["#f4827a", "#9a1a1a"],
  kicker: "Free PDF tools online",
  hub: { label: "Open PDF tools", href: DOMAIN_META.pdf.href },
  chapters: [
    {
      title: "Get the paperwork over with",
      text: `Merge, sign, redact, compress ${more("pdf", 4)}, with no watermark and no ads.`,
    },
    {
      title: "Loose pages become one file",
      text: "Scans, letters, that one page from your bank. Put them in order and Merge PDF joins them.",
      link: tool("merge-pdf"),
    },
    {
      title: "Private words get blacked out",
      text: "Redact PDF removes the words themselves. Nobody can copy them out from under the black bar.",
      link: tool("redact-pdf"),
    },
    {
      title: "Signed, then squeezed",
      text: "Put your signature on the page, then compress the file until it is small enough to send.",
      link: tool("sign-pdf"),
    },
    {
      title: REAL_APP,
      text: "This is a recording of Redact PDF hiding a name and a phone number on a sample invoice.",
    },
  ],
};

const IMAGES: Mode = {
  id: "images",
  name: "Images",
  ink: "#0b7350",
  on: "#ffffff",
  link: "#0b7350",
  paper: "#dfe8e5",
  deep: "#062f22",
  tick: "#0b7350",
  rib: ["#5fc39a", "#064d36"],
  kicker: "Free image tools online",
  hub: { label: "Open image tools", href: DOMAIN_META.image.href },
  chapters: [
    {
      title: "Fix the photo you already took",
      text: `Enhance, crop, resize, cut out the background ${more("image", 4)}.`,
    },
    {
      title: "Flat colours wake up",
      text: "Auto enhance evens out the contrast and lifts the colour of a dull picture.",
      link: tool("auto-enhance"),
    },
    {
      title: "Trim it to the part that matters",
      text: "Pull the corners in. Everything outside the frame goes.",
      link: tool("crop-image"),
    },
    {
      title: "The background lets go",
      text: "Remove background cuts out the subject and leaves the rest transparent.",
      link: tool("remove-background"),
    },
    { title: REAL_APP, text: "This is a recording of Remove background cutting a mug out of its photo." },
  ],
};

const VIDEOS: Mode = {
  id: "videos",
  name: "Videos",
  ink: "#2444c0",
  on: "#ffffff",
  link: "#2444c0",
  paper: "#e1e3f1",
  deep: "#101c52",
  tick: "#2444c0",
  rib: ["#869cf7", "#172d8c"],
  kicker: "Free video tools online",
  hub: { label: "Open video tools", href: DOMAIN_META.video.href },
  chapters: [
    {
      title: "Keep only the good seconds",
      text: `Trim, reverse, compress, make a GIF ${more("video", 4)}.`,
    },
    {
      title: "Snip off the shaky end",
      text: "Pick where the clip starts and stops. Trim video drops the rest.",
      link: tool("trim-video"),
    },
    {
      title: "Run it backwards",
      text: "Reverse video plays the whole clip from end to start. Scroll and watch the macaw fly back.",
      link: tool("reverse-video"),
    },
    {
      title: "Join the ends, get a GIF",
      text: "Video to GIF turns a short clip into a loop that plays forever.",
      link: tool("video-to-gif"),
    },
    { title: REAL_APP, text: "This is a recording of Video to GIF turning a boat clip into a loop." },
  ],
};

const SOCIAL: Mode = {
  id: "social",
  name: "Social",
  ink: "#ffc61a",
  on: "#1c1c1f",
  link: "#7d5000",
  paper: "#fff2c6",
  deep: "#3d2900",
  tick: "#0b7350",
  rib: ["#fff1a6", "#f29b00"],
  kicker: "Free social media downloaders",
  hub: { label: "Open social tools", href: DOMAIN_META.social.href },
  chapters: [
    {
      title: "Save the post, not just the link",
      text: "Instagram Reels and posts, Pinterest pins and Threads videos, saved as normal files.",
    },
    {
      title: "Paste the link",
      text: "Copy it from the app and paste it in. That is all the tool needs.",
      link: tool("instagram-reels-download"),
    },
    {
      title: "Out comes a file",
      text: "The Reel leaves the app and lands on your device as a normal video.",
      link: tool("instagram-reels-download"),
    },
    {
      title: "Posts, pins and Threads too",
      text: "Photos, videos and carousels all come out as files you can keep.",
      link: { label: "See all social tools", href: DOMAIN_META.social.href },
    },
    {
      title: "Try it with your link",
      text: "Paste one from Instagram, Pinterest or Threads and we open the right tool. Save only what you have the right to keep.",
    },
  ],
};

/** The modes this deployment offers. Without the downloaders there is no Social story to tell. */
export const HOME_MODES: Mode[] = DOWNLOADS_ENABLED ? [PDF, IMAGES, VIDEOS, SOCIAL] : [PDF, IMAGES, VIDEOS];

/** The last two chapters are the same for every kind of file, but not for every deployment. */
export const CHECKED: Chapter = {
  title: "We open it before you do",
  text: "Every result is opened again and tested before the download button shows up. If something broke, you hear about it here, not from the person you sent it to.",
};

export const GONE: Chapter = HOSTED
  ? {
      title: "Fifteen minutes later, it is gone",
      text: "Your file and the result are deleted from the server. Until then, only your account can open them.",
    }
  : {
      title: "Fifteen minutes later, it is gone",
      text: `Everything runs on your own computer. The working copies are cleared after ${RETENTION_MINUTES} minutes, and your original stays where it was.`,
    };

/** What it takes to use a tool here. A self-hosted copy has no accounts. */
export const ACCOUNT_NOTE = !HOSTED
  ? "No account needed."
  : INVITE_ONLY
    ? "You need a free account to use the tools, and accounts are by invite for now."
    : "You need a free account to use the tools.";
