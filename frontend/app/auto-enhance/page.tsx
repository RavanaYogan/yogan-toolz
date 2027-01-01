"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, Slider, SubmitButton } from "@/components/ui";
import { IMAGE_ACCEPT, runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

function Controls({
  busy,
  run,
}: {
  file: UploadedFile;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
}) {
  const [strength, setStrength] = useState(0.6);

  return (
    <>
      <Field
        label="Strength"
        hint="How hard to push contrast, colour and sharpness. 0.6 suits most photos."
      >
        <Slider
          ariaLabel="Enhancement strength"
          value={strength}
          min={0}
          max={1}
          step={0.05}
          onChange={(next) => setStrength(Number(next.toFixed(2)))}
        />
      </Field>

      <p className="mb-5 text-sm text-muted">
        Evens out contrast in local areas first, so a bright sky cannot flatten
        a dark foreground, then lifts the tonal range, colour and sharpness.
      </p>

      <SubmitButton
        label="Enhance image"
        busy={busy}
        onClick={() => run({ strength })}
      />
    </>
  );
}

export default function AutoEnhancePage() {
  return (
    <SingleFileTool
      title="Auto enhance"
      slug="auto-enhance"
      description="Even out contrast and lift colour on a flat photo."
      endpoint="auto-enhance"
      kind="image"
      accept={IMAGE_ACCEPT}
      uploadLabel="Upload your image"
      uploadHint="JPG, PNG, WEBP, TIFF, BMP and HEIC. Up to 100 MB."
      onRun={runTool}
      controls={({ file, busy, run }) => (
        <Controls key={file.file_id} file={file} busy={busy} run={run} />
      )}
    />
  );
}
