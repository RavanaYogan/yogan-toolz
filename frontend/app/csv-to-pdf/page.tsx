"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, SubmitButton, Toggle } from "@/components/ui";
import { runTool } from "@/lib/api";

type PageSize = "a4" | "letter";
type Orientation = "auto" | "portrait" | "landscape";

export default function CsvToPdfPage() {
  const [pageSize, setPageSize] = useState<PageSize>("a4");
  const [orientation, setOrientation] = useState<Orientation>("auto");
  const [header, setHeader] = useState(true);

  return (
    <SingleFileTool
      title="CSV to PDF"
      slug="csv-to-pdf"
      description="Print a CSV spreadsheet as a tidy table, with the header on every page."
      uploadLabel="Upload your CSV file"
      uploadHint="Comma, semicolon, tab or pipe separated. Up to 20,000 rows and 40 columns."
      accept=".csv,.tsv,.txt,text/csv,text/plain"
      kind="text"
      endpoint="csv-to-pdf"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <div className="mb-6">
            <Toggle
              checked={header}
              onChange={setHeader}
              label="First row is a header"
              hint="Drawn in bold and repeated at the top of every page."
            />
          </div>

          <Field label="Orientation">
            <RadioRow
              name="orientation"
              value={orientation}
              onChange={setOrientation}
              options={[
                { value: "auto", label: "Auto", hint: "Landscape when the table has more than 6 columns." },
                { value: "portrait", label: "Portrait" },
                { value: "landscape", label: "Landscape" },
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

          <SubmitButton
            label="Convert to PDF"
            busy={busy}
            onClick={() => run({ page_size: pageSize, orientation, header })}
          />
        </>
      )}
    />
  );
}
