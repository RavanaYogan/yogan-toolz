"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, SubmitButton, TextInput } from "@/components/ui";
import { runTool } from "@/lib/api";

export default function ExtractPagesPage() {
  const [pages, setPages] = useState("");

  return (
    <SingleFileTool
      title="Extract pages"
      slug="extract-pages"
      description="Pull selected pages out of a PDF into a brand new document."
      endpoint="extract-pages"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <Field label="Pages to extract">
            <TextInput
              ariaLabel="Pages to extract"
              value={pages}
              onChange={setPages}
              placeholder="1-5, 8, 10-15"
            />
          </Field>
          <SubmitButton
            label="Extract pages"
            busy={busy}
            disabled={!pages.trim()}
            onClick={() => run({ pages })}
          />
        </>
      )}
    />
  );
}
