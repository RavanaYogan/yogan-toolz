"use client";

import { useState } from "react";

import ImageCropper from "@/components/ImageCropper";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, SubmitButton } from "@/components/ui";
import type { Region } from "@/components/ImageCropper";
import { IMAGE_ACCEPT, runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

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

  // Opens on the middle half of the picture: a visible starting box makes the
  // handles discoverable, where a zero-size one would look like nothing.
  const [region, setRegion] = useState<Region>({
    x: Math.round(sourceW / 4),
    y: Math.round(sourceH / 4),
    width: Math.max(Math.round(sourceW / 2), 1),
    height: Math.max(Math.round(sourceH / 2), 1),
  });

  return (
    <>
      <Field label="Area to keep" hint={`Source is ${sourceW}x${sourceH}.`}>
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

      <SubmitButton
        label="Crop image"
        busy={busy}
        disabled={region.width < 1 || region.height < 1}
        onClick={() => run(region)}
      />
    </>
  );
}

export default function CropImagePage() {
  return (
    <SingleFileTool
      title="Crop image"
      slug="crop-image"
      description="Trim a picture down to the part that matters."
      endpoint="crop-image"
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
