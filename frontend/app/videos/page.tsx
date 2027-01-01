import HubPage from "@/components/HubPage";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Free Video Tools Online: Trim, Compress, GIF",
  description:
    "Free online video tools: compress, trim, convert, merge, rotate, crop, reverse and speed up videos, extract audio and make GIFs.",
  path: "/videos",
});

export default function VideoHub() {
  return <HubPage domain="video" />;
}
