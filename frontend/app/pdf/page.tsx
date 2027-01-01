import HubPage from "@/components/HubPage";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Free PDF Tools Online: Compress, Merge, Split, Edit PDF",
  description:
    "Free online PDF tools: compress, merge, split, rotate, watermark, protect, unlock, repair and OCR PDF files. No watermark, no ads.",
  path: "/pdf",
});

export default function PdfHub() {
  return <HubPage domain="pdf" />;
}
