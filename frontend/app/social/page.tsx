import HubPage from "@/components/HubPage";
import { pageMetadata } from "@/lib/seo";
import { notFound } from "next/navigation";

import { toolsInDomain } from "@/lib/tools";

export const metadata = pageMetadata({
  title: "Free Downloader: Instagram, Pinterest, Threads",
  description:
    "Free online social tools: save public Threads videos, Pinterest pins, Instagram Reels and Instagram posts as MP4 and JPG files.",
  path: "/social",
});

export default function SocialHub() {
  if (!toolsInDomain("social").length) notFound();

  return <HubPage domain="social" />;
}
