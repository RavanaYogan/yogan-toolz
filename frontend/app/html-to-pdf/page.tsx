"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, SubmitButton } from "@/components/ui";
import { runTool } from "@/lib/api";

type PageSize = "auto" | "a4" | "a5" | "letter";

export default function HtmlToPdfPage() {
  const [pageSize, setPageSize] = useState<PageSize>("auto");

  return (
    <SingleFileTool
      title="HTML to PDF"
      slug="html-to-pdf"
      description="Turn a saved web page or HTML file into a PDF, styles and all."
      uploadLabel="Upload your HTML file"
      uploadHint="One .html file up to 5 MB. Pictures must be embedded in it; links to other files and websites are not loaded."
      accept=".html,.htm,.xhtml,text/html"
      kind="text"
      endpoint="html-to-pdf"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <Field label="Page size">
            <RadioRow
              name="page-size"
              value={pageSize}
              onChange={setPageSize}
              options={[
                { value: "auto", label: "As the page asks", hint: "Uses the page's own print size, or A4." },
                { value: "a4", label: "A4" },
                { value: "a5", label: "A5" },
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
