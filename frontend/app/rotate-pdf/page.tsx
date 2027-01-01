"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, SubmitButton, TextInput } from "@/components/ui";
import { runTool } from "@/lib/api";

type Rotation = "90" | "180" | "270";

export default function RotatePdfPage() {
  const [rotation, setRotation] = useState<Rotation>("90");
  const [scope, setScope] = useState<"all" | "some">("all");
  const [pages, setPages] = useState("");

  return (
    <SingleFileTool
      title="Rotate PDF"
      slug="rotate-pdf"
      description="Rotate your PDF the way you need it, one page or all at once."
      endpoint="rotate"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <Field label="Rotation">
            <RadioRow
              name="rotation"
              value={rotation}
              onChange={setRotation}
              options={[
                { value: "90", label: "90° clockwise" },
                { value: "180", label: "180°" },
                { value: "270", label: "90° counter-clockwise" },
              ]}
            />
          </Field>

          <Field label="Pages">
            <RadioRow
              name="scope"
              value={scope}
              onChange={setScope}
              options={[
                { value: "all", label: "All pages" },
                { value: "some", label: "Selected pages" },
              ]}
            />
          </Field>

          {scope === "some" && (
            <Field label="Which pages">
              <TextInput
                ariaLabel="Which pages"
                value={pages}
                onChange={setPages}
                placeholder="1-5, 8, 10-15"
              />
            </Field>
          )}

          <SubmitButton
            label="Rotate PDF"
            busy={busy}
            disabled={scope === "some" && !pages.trim()}
            onClick={() =>
              run({
                rotation: Number(rotation),
                pages: scope === "some" ? pages : null,
              })
            }
          />
        </>
      )}
    />
  );
}
