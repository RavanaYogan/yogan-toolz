"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, SubmitButton } from "@/components/ui";
import { runTool } from "@/lib/api";

type PageSize = "a5" | "a4" | "letter";

export default function EpubToPdfPage() {
  const [pageSize, setPageSize] = useState<PageSize>("a5");

  return (
    <SingleFileTool
      title="EPUB to PDF"
      slug="epub-to-pdf"
      description="Turn an e-book into a PDF, chapters in reading order with its pictures and styles."
      uploadLabel="Upload your EPUB"
      uploadHint="A DRM-free .epub file. Books bought with copy protection cannot be converted."
      accept=".epub,application/epub+zip"
      kind="zip"
      endpoint="epub-to-pdf"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <Field label="Page size">
            <RadioRow
              name="page-size"
              value={pageSize}
              onChange={setPageSize}
              options={[
                { value: "a5", label: "A5", hint: "Book sized. Comfortable on phones and e-readers." },
                { value: "a4", label: "A4" },
                { value: "letter", label: "US Letter" },
              ]}
            />
          </Field>

          <SubmitButton
            label="Convert to PDF"
            busy={busy}
            onClick={() => run({ page_size: pageSize })}
          />
        </>
      )}
    />
  );
}
