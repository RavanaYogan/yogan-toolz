"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, SubmitButton, TextInput } from "@/components/ui";
import { runTool } from "@/lib/api";

export default function CropPage() {
  const [left, setLeft] = useState("0");
  const [top, setTop] = useState("0");
  const [right, setRight] = useState("0");
  const [bottom, setBottom] = useState("0");

  const anySet = [left, top, right, bottom].some((v) => Number(v) > 0);

  return (
    <SingleFileTool
      title="Crop PDF"
      slug="crop-pdf"
      description="Trim the margins. Values are points (72 = 1 inch) taken from each edge."
      endpoint="crop"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Left"><TextInput ariaLabel="Left" type="number" value={left} onChange={setLeft} /></Field>
            <Field label="Top"><TextInput ariaLabel="Top" type="number" value={top} onChange={setTop} /></Field>
            <Field label="Right"><TextInput ariaLabel="Right" type="number" value={right} onChange={setRight} /></Field>
            <Field label="Bottom"><TextInput ariaLabel="Bottom" type="number" value={bottom} onChange={setBottom} /></Field>
          </div>
          <p className="mb-4 text-xs text-muted">
            Cropping hides content, it does not delete it. To truly remove text, use Redact.
          </p>
          <SubmitButton label="Crop PDF" busy={busy} disabled={!anySet}
            onClick={() => run({
              left: Number(left), top: Number(top),
              right: Number(right), bottom: Number(bottom),
            })} />
        </>
      )}
    />
  );
}
