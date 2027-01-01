import HubPage from "@/components/HubPage";
import { pageMetadata } from "@/lib/seo";
import { DOWNLOADS_ENABLED } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Free Audio Tools Online: Cut, Merge, Fade, MP3 Cutter",
  description:
    "Free online audio tools: cut, split, merge, fade, and change the volume or speed of MP3, WAV and M4A files." +
    (DOWNLOADS_ENABLED ? " Save YouTube videos as MP3." : ""),
  path: "/audio",
});

export default function AudioHub() {
  return <HubPage domain="audio" />;
}
