"use client";

import SingleFileTool from "@/components/SingleFileTool";
import { SubmitButton } from "@/components/ui";
import { runTool } from "@/lib/api";

export default function RepairPdfPage() {
  return (
    <SingleFileTool
      title="Repair PDF"
      slug="repair-pdf"
      description="Repair a damaged PDF and recover data from a corrupt PDF."
      // Damaged files cannot pass the normal readable-PDF check.
      kind="damaged_pdf"
      endpoint="repair"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <p className="mb-6 text-sm text-muted">
            We rebuild the file&apos;s internal index and recover every page still
            present. Data that is genuinely missing from the file cannot be
            restored.
          </p>
          <SubmitButton label="Repair PDF" busy={busy} onClick={() => run({})} />
        </>
      )}
    />
  );
}
