"use client";

import SingleFileTool from "@/components/SingleFileTool";
import { SubmitButton } from "@/components/ui";
import { runTool } from "@/lib/api";

export default function FlattenPdfPage() {
  return (
    <SingleFileTool
      title="Flatten PDF"
      slug="flatten-pdf"
      description="Bake form fields, comments and stamps into the pages so nobody can edit them."
      endpoint="flatten"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <p className="mb-4 text-xs text-muted">
            Filled-in forms, highlights, comments and stamps become part of the
            page. They print as you see them and can no longer be changed.
          </p>
          <SubmitButton label="Flatten PDF" busy={busy} onClick={() => run({})} />
        </>
      )}
    />
  );
}
