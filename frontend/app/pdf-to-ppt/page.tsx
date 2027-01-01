"use client";

import SingleFileTool from "@/components/SingleFileTool";
import { SubmitButton } from "@/components/ui";
import { runTool } from "@/lib/api";

export default function PdfToPptPage() {
  return (
    <SingleFileTool
      title="PDF to PPT"
      slug="pdf-to-ppt"
      description="Turn each PDF page into a PowerPoint slide that looks exactly like the page."
      endpoint="pdf-to-ppt"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <p className="mb-4 text-xs text-muted">
            Each slide holds a picture of its page, so it looks exactly like the
            PDF. Text on the slides cannot be edited. Up to 300 pages.
          </p>
          <SubmitButton label="Convert to PPT" busy={busy} onClick={() => run({})} />
        </>
      )}
    />
  );
}
