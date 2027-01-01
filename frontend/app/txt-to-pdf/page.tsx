"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, SubmitButton } from "@/components/ui";
import { runTool } from "@/lib/api";

type PageSize = "a4" | "letter";
type Font = "sans" | "mono";
type FontSize = "9" | "11" | "14";

export default function TxtToPdfPage() {
  const [pageSize, setPageSize] = useState<PageSize>("a4");
  const [font, setFont] = useState<Font>("sans");
  const [fontSize, setFontSize] = useState<FontSize>("11");

  return (
    <SingleFileTool
      title="TXT to PDF"
      slug="txt-to-pdf"
      description="Turn a plain text file into a clean PDF, with every line break kept."
      uploadLabel="Upload your text file"
      uploadHint="A .txt file up to 5 MB. UTF-8, UTF-16 and Windows text all work."
      accept=".txt,.text,.log,.md,text/plain"
      kind="text"
      endpoint="txt-to-pdf"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <Field label="Font">
            <RadioRow
              name="font"
              value={font}
              onChange={setFont}
              options={[
                { value: "sans", label: "Sans", hint: "Easy reading for notes and letters." },
                { value: "mono", label: "Monospace", hint: "Keeps columns, code and logs lined up." },
              ]}
            />
          </Field>

          <Field label="Text size">
            <RadioRow
              name="font-size"
              value={fontSize}
              onChange={setFontSize}
              options={[
                { value: "9", label: "Small" },
                { value: "11", label: "Normal" },
                { value: "14", label: "Large" },
              ]}
            />
          </Field>

          <Field label="Page size">
            <RadioRow
              name="page-size"
              value={pageSize}
              onChange={setPageSize}
              options={[
                { value: "a4", label: "A4" },
                { value: "letter", label: "US Letter" },
              ]}
            />
          </Field>

          <p className="mb-4 text-xs text-muted">
            Latin, Greek and Cyrillic text print correctly. Tamil and other Indic
            scripts are not laid out correctly yet.
          </p>

          <SubmitButton
            label="Convert to PDF"
            busy={busy}
            onClick={() =>
              run({ page_size: pageSize, font, font_size: Number(fontSize) })
            }
          />
        </>
      )}
    />
  );
}
