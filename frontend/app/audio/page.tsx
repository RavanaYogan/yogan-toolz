import HubHeader from "@/components/HubHeader";
import HubSeo from "@/components/HubSeo";
import ToolGrid from "@/components/ToolGrid";
import { pageMetadata } from "@/lib/seo";
import { DOWNLOADS_ENABLED } from "@/lib/site";
import { toolsInDomain } from "@/lib/tools";

export const metadata = pageMetadata({
  title: "Free Audio Tools Online: Cut, Merge, Fade, MP3 Cutter",
  description:
    "Free online audio tools: cut, split, merge, fade, change volume and speed of MP3, WAV and M4A, put music on pictures or video, and extract audio." +
    (DOWNLOADS_ENABLED ? " Save YouTube videos as MP3." : ""),
  path: "/audio",
});

export default function AudioHub() {
  const tools = toolsInDomain("audio");

  return (
    <main className="mx-auto w-full max-w-7xl px-6 pb-20 pt-14">
      <HubHeader domain="audio" count={tools.length} />
      <ToolGrid domain="audio" />
      <HubSeo domain="audio" />
    </main>
  );
}
