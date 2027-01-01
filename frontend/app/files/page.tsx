import HubPage from "@/components/HubPage";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Free File Tools Online: Create ZIP Files",
  description:
    "Free online file tools: zip whole folders or a set of files into one archive.",
  path: "/files",
});

export default function FilesHub() {
  return <HubPage domain="files" />;
}
