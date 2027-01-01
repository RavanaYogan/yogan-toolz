import HubPage from "@/components/HubPage";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Free Image Tools Online: Resize, Crop, Cut Out",
  description:
    "Free online image tools: resize, compress, convert, crop, upscale, remove background and watermark, enhance and denoise photos.",
  path: "/images",
});

export default function ImageHub() {
  return <HubPage domain="image" />;
}
