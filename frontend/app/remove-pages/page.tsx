"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, SubmitButton, TextInput } from "@/components/ui";
import { runTool } from "@/lib/api";

export default function RemovePagesPage() {
  const [pages, setPages] = useState("");

  return (
    <SingleFileTool
      title="Remove pages"
      slug="remove-pages"
      description="Delete the pages you don't need and keep the rest in one PDF."
      endpoint="remove-pages"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <Field label="Pages to remove">
            <TextInput
              ariaLabel="Pages to remove"
              value={pages}
              onChange={setPages}
              placeholder="1-5, 8, 10-15"
            />
          </Field>
          <SubmitButton
            label="Remove pages"
            busy={busy}
            disabled={!pages.trim()}
            onClick={() => run({ pages })}
          />
        </>
      )}
    />
  );
}
