"use client";

import { useState } from "react";

import ImageCropper from "@/components/ImageCropper";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, Slider, SubmitButton } from "@/components/ui";
import type { Region } from "@/components/ImageCropper";
import { IMAGE_ACCEPT, runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

type Method = "telea" | "navier-stokes";

//: Matches the backend's guard: past this there is no context left to rebuild from.
const MAX_REGION_FRACTION = 0.5;

function Controls({
  file,
  busy,
  run,
  inputUrl,
}: {
  file: UploadedFile;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
  inputUrl: string | null;
}) {
  const [sourceW, sourceH] = (file.details?.resolution ?? "1000x1000")
    .split("x")
    .map(Number);

  const [region, setRegion] = useState<Region>({
    x: Math.round(sourceW / 10),
    y: Math.round(sourceH / 10),
    width: Math.max(Math.round(sourceW / 5), 1),
    height: Math.max(Math.round(sourceH / 5), 1),
  });
  const [radius, setRadius] = useState(5);
  const [method, setMethod] = useState<Method>("telea");

  const covered = (region.width * region.height) / (sourceW * sourceH);
  const tooLarge = covered > MAX_REGION_FRACTION;

  return (
    <>
      <Field
        label="Watermark area"
        hint={`Source is ${sourceW}x${sourceH}. Draw a box over just the watermark.`}
      >
        {inputUrl ? (
          <ImageCropper
            src={inputUrl}
            sourceWidth={sourceW}
            sourceHeight={sourceH}
            value={region}
            onChange={setRegion}
          />
        ) : (
          <p className="text-sm text-muted">Preview unavailable for this file.</p>
        )}
      </Field>

      <Field
        label="Blend radius"
        hint="How far around the region the repair samples from."
      >
        <Slider
          ariaLabel="Inpainting radius"
          value={radius}
          min={1}
          max={30}
          suffix="px"
          onChange={setRadius}
        />
      </Field>

      <Field label="Method">
        <RadioRow
          name="method"
          value={method}
          onChange={setMethod}
          options={[
            {
              value: "telea",
              label: "Telea",
              hint: "Fast, follows texture inward. The safe default.",
            },
            {
              value: "navier-stokes",
              label: "Navier-Stokes",
              hint: "Continues edges and gradients. Better over smooth areas.",
            },
          ]}
        />
      </Field>

      <p className="mb-5 text-sm text-muted">
        The covered pixels are rebuilt from their surroundings. Detail the
        watermark hid cannot be recovered — it is not in the file.
      </p>

      {tooLarge && (
        <p className="mb-4 text-sm text-accent">
          That region covers {Math.round(covered * 100)}% of the picture.
          Inpainting needs surrounding detail — mark a smaller area.
        </p>
      )}

      <SubmitButton
        label="Remove watermark"
        busy={busy}
        disabled={tooLarge}
        onClick={() => run({ ...region, radius, method })}
      />
    </>
  );
}

export default function RemoveWatermarkPage() {
  return (
    <SingleFileTool
      title="Remove watermark"
      slug="remove-watermark"
      description="Mark a logo or caption and rebuild the pixels underneath."
      endpoint="remove-watermark"
      kind="image"
      accept={IMAGE_ACCEPT}
      uploadLabel="Upload your image"
      uploadHint="JPG, PNG, WEBP, TIFF, BMP and HEIC. Up to 100 MB."
      onRun={runTool}
      controls={({ file, busy, run, inputUrl }) => (
        <Controls
          key={file.file_id}
          file={file}
          busy={busy}
          run={run}
          inputUrl={inputUrl}
        />
      )}
    />
  );
}
