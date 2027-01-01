"use client";

import SingleFileTool from "@/components/SingleFileTool";
import { SubmitButton } from "@/components/ui";
import { runTool } from "@/lib/api";

export default function ZipToPdfPage() {
  return (
    <SingleFileTool
      title="ZIP to PDF"
      slug="zip-to-pdf"
      description="Combine every image and PDF inside a ZIP into one PDF, in file-name order."
      uploadLabel="Upload your ZIP file"
      uploadHint="JPG, PNG, WebP, HEIC, TIFF and PDF files inside are used. Other files are skipped."
      accept=".zip,application/zip"
      kind="zip"
      endpoint="zip-to-pdf"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <p className="mb-4 text-xs text-muted">
            Files go in name order, folders included, so page2 comes before
            page10. Password protected PDFs inside are skipped.
          </p>
          <SubmitButton label="Convert to PDF" busy={busy} onClick={() => run({})} />
        </>
      )}
    />
  );
}
