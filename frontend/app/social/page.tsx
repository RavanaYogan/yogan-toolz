import HubHeader from "@/components/HubHeader";
import HubSeo from "@/components/HubSeo";
import ToolGrid from "@/components/ToolGrid";
import { pageMetadata } from "@/lib/seo";
import { notFound } from "next/navigation";

import { toolsInDomain } from "@/lib/tools";

export const metadata = pageMetadata({
  title: "Free Social Media Downloader: YouTube to MP3, Pinterest, Instagram Reels and Posts",
  description:
    "Free online social tools: save public YouTube videos as MP3, and Pinterest pins, Instagram Reels and Instagram posts as full-quality MP4 and JPG files.",
  path: "/social",
});

export default function SocialHub() {
  const tools = toolsInDomain("social");
  if (!tools.length) notFound();

  return (
    <main className="mx-auto w-full max-w-7xl px-6 pb-20 pt-14">
      <HubHeader domain="social" count={tools.length} />
      <ToolGrid domain="social" />
      <HubSeo domain="social" />
    </main>
  );
}
