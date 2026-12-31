import type { Metadata } from "next";
import { notFound } from "next/navigation";

import ToolSeo from "@/components/ToolSeo";
import { findTool, toolPageMetadata } from "@/lib/seo";

const SLUG = "instagram-story-download";

export const metadata: Metadata = toolPageMetadata(SLUG);

export default function ToolLayout({ children }: { children: React.ReactNode }) {
  const tool = findTool(SLUG);
  if (!tool) notFound();
  return (
    <>
      {children}
      <ToolSeo tool={tool} />
    </>
  );
}
