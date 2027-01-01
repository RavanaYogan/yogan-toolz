"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, SubmitButton, TextInput } from "@/components/ui";
import { runTool } from "@/lib/api";

type Position =
  | "top-left" | "top-center" | "top-right"
  | "bottom-left" | "bottom-center" | "bottom-right";

export default function PageNumbersPage() {
  const [position, setPosition] = useState<Position>("bottom-center");
  const [start, setStart] = useState("1");

  return (
    <SingleFileTool
      title="Add page numbers"
      slug="page-numbers"
      description="Number the pages. Pick a corner and where the count starts."
      endpoint="page-numbers"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <Field label="Position">
            <RadioRow name="position" value={position} onChange={setPosition}
              options={[
                { value: "top-left", label: "Top left" },
                { value: "top-center", label: "Top center" },
                { value: "top-right", label: "Top right" },
                { value: "bottom-left", label: "Bottom left" },
                { value: "bottom-center", label: "Bottom center" },
                { value: "bottom-right", label: "Bottom right" },
              ]} />
          </Field>
          <Field label="Starting number">
            <TextInput ariaLabel="Starting number" type="number" value={start} onChange={setStart} />
          </Field>
          <SubmitButton label="Add page numbers" busy={busy}
            onClick={() => run({ position, start_number: Number(start) })} />
        </>
      )}
    />
  );
}
