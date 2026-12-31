import type { Metadata } from "next";
import { notFound } from "next/navigation";

import ToolSeo from "@/components/ToolSeo";
import { findTool, toolMetadata } from "@/lib/seo";

const SLUG = "threads-download";

export const metadata: Metadata = toolMetadata(SLUG);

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
