"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, Slider, SubmitButton } from "@/components/ui";
import { IMAGE_ACCEPT, runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

//: Matches the backend's ceiling. Non-local means is slow on large frames.
const MAX_INPUT_PIXELS = 40_000_000;

function Controls({
  file,
  busy,
  run,
}: {
  file: UploadedFile;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
}) {
  const [sourceW, sourceH] = (file.details?.resolution ?? "1000x1000")
    .split("x")
    .map(Number);
  const [strength, setStrength] = useState(6);

  const tooLarge = sourceW * sourceH > MAX_INPUT_PIXELS;

  return (
    <>
      <Field
        label="Strength"
        hint="Higher removes more grain but also more fine texture."
      >
        <Slider
          ariaLabel="Denoise strength"
          value={strength}
          min={1}
          max={20}
          onChange={setStrength}
        />
      </Field>

      <p className="mb-5 text-sm text-muted">
        Averages each pixel against similar-looking areas elsewhere in the
        frame, so repeated texture survives and random grain cancels out. Large
        pictures take a while.
      </p>

      {tooLarge && (
        <p className="mb-4 text-sm text-accent">
          This picture is {sourceW}x{sourceH}, past the{" "}
          {MAX_INPUT_PIXELS / 1_000_000}-megapixel limit. Resize it first.
        </p>
      )}

      <SubmitButton
        label="Denoise image"
        busy={busy}
        disabled={tooLarge}
        onClick={() => run({ strength })}
      />
    </>
  );
}

export default function DenoiseImagePage() {
  return (
    <SingleFileTool
      title="Denoise image"
      slug="denoise-image"
      description="Clear sensor grain from a photo while keeping its edges."
      endpoint="denoise-image"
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
