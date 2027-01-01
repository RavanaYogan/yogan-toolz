"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, SubmitButton, Toggle } from "@/components/ui";
import { IMAGE_ACCEPT, runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

type Scale = "2" | "3" | "4";

//: Matches the backend's ceiling, so an impossible size is refused here first.
const MAX_OUTPUT_PIXELS = 80_000_000;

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

  const [scale, setScale] = useState<Scale>("2");
  const [sharpen, setSharpen] = useState(true);

  const factor = Number(scale);
  const target: [number, number] = [sourceW * factor, sourceH * factor];
  const tooBig = target[0] * target[1] > MAX_OUTPUT_PIXELS;

  return (
    <>
      <Field label="Scale" hint={`Source is ${sourceW}x${sourceH}.`}>
        <RadioRow
          name="scale"
          value={scale}
          onChange={setScale}
          options={[
            { value: "2", label: "2x", hint: `${sourceW * 2}x${sourceH * 2}` },
            { value: "3", label: "3x", hint: `${sourceW * 3}x${sourceH * 3}` },
            { value: "4", label: "4x", hint: `${sourceW * 4}x${sourceH * 4}` },
          ]}
        />
      </Field>

      <Field label="Sharpening">
        <Toggle
          checked={sharpen}
          label="Sharpen edges"
          hint="Restores the crispness that enlarging softens. Leave on for photos."
          onChange={setSharpen}
        />
      </Field>

      <p className="mb-5 text-sm text-muted">
        This enlarges with Lanczos resampling — it cannot invent detail the
        original never captured, so a small blurry photo stays blurry, just
        bigger.
      </p>

      {tooBig && (
        <p className="mb-4 text-sm text-accent">
          {target[0]}x{target[1]} is past the {MAX_OUTPUT_PIXELS / 1_000_000}
          -megapixel ceiling. Pick a smaller scale.
        </p>
      )}

      <SubmitButton
        label="Upscale image"
        busy={busy}
        disabled={tooBig}
        onClick={() => run({ scale: factor, sharpen })}
      />
    </>
  );
}

export default function UpscaleImagePage() {
  return (
    <SingleFileTool
      title="Upscale image"
      slug="upscale-image"
      description="Enlarge a picture 2x to 4x with Lanczos and edge sharpening."
      endpoint="upscale-image"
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
