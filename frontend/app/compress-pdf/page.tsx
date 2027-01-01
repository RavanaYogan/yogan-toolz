"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, SubmitButton } from "@/components/ui";
import { runTool } from "@/lib/api";

type Level = "low" | "balanced" | "maximum";

export default function CompressPdfPage() {
  const [level, setLevel] = useState<Level>("balanced");

  return (
    <SingleFileTool
      title="Compress PDF"
      slug="compress-pdf"
      description="Reduce file size while optimizing for maximal PDF quality."
      endpoint="compress"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <Field label="Compression level">
            <RadioRow
              name="level"
              value={level}
              onChange={setLevel}
              options={[
                {
                  value: "low",
                  label: "Low compression",
                  hint: "Lossless. Images keep their quality; savings are smaller.",
                },
                {
                  value: "balanced",
                  label: "Balanced",
                  hint: "Images drop to 150 DPI. Good quality, solid savings.",
                },
                {
                  value: "maximum",
                  label: "Maximum compression",
                  hint: "Images drop to 96 DPI. Smallest file, visibly softer images.",
                },
              ]}
            />
          </Field>
          <SubmitButton label="Compress PDF" busy={busy} onClick={() => run({ level })} />
        </>
      )}
    />
  );
}
