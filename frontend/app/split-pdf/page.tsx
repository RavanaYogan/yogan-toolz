"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, SubmitButton, TextInput } from "@/components/ui";
import { runTool } from "@/lib/api";

type Mode = "ranges" | "every_page" | "every_n";

export default function SplitPdfPage() {
  const [mode, setMode] = useState<Mode>("ranges");
  const [pages, setPages] = useState("");
  const [everyN, setEveryN] = useState("2");

  return (
    <SingleFileTool
      title="Split PDF"
      slug="split-pdf"
      description="Separate one page or a whole set into independent PDF files."
      endpoint="split"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <Field label="Split mode">
            <RadioRow
              name="mode"
              value={mode}
              onChange={setMode}
              options={[
                {
                  value: "ranges",
                  label: "Extract page range",
                  hint: "Pull the pages you pick into one PDF.",
                },
                {
                  value: "every_page",
                  label: "Split every page",
                  hint: "One PDF per page, delivered as a ZIP.",
                },
                {
                  value: "every_n",
                  label: "Split every N pages",
                  hint: "Fixed-size chunks, delivered as a ZIP.",
                },
              ]}
            />
          </Field>

          {mode === "ranges" && (
            <Field label="Pages">
              <TextInput
                ariaLabel="Pages"
                value={pages}
                onChange={setPages}
                placeholder="1-5, 8, 10-15"
              />
            </Field>
          )}

          {mode === "every_n" && (
            <Field label="Pages per file">
              <TextInput
                ariaLabel="Pages per file"
                type="number"
                value={everyN}
                onChange={setEveryN}
              />
            </Field>
          )}

          <SubmitButton
            label="Split PDF"
            busy={busy}
            disabled={mode === "ranges" && !pages.trim()}
            onClick={() =>
              run({
                mode,
                pages: mode === "ranges" ? pages : null,
                every_n: mode === "every_n" ? Number(everyN) : null,
              })
            }
          />
        </>
      )}
    />
  );
}
