"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, Slider, SubmitButton } from "@/components/ui";
import { IMAGE_ACCEPT, runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

function Controls({
  file,
  busy,
  run,
}: {
  file: UploadedFile;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
}) {
  const [quality, setQuality] = useState(75);
  const sourceFormat = file.details?.image_format ?? "";
  const lossless = sourceFormat === "PNG" || sourceFormat === "BMP";

  return (
    <>
      <Field
        label="Quality"
        hint="Lower is a smaller file with more visible artefacts. 75 is a good default."
      >
        <Slider
          ariaLabel="Encoder quality"
          value={quality}
          min={1}
          max={100}
          onChange={setQuality}
        />
      </Field>

      {lossless && (
        <p className="mb-5 text-sm text-muted">
          {sourceFormat} has no quality setting, so this is re-encoded as JPEG —
          or WEBP if the picture has transparency to keep.
        </p>
      )}

      <SubmitButton
        label="Compress image"
        busy={busy}
        onClick={() => run({ quality })}
      />
    </>
  );
}

export default function CompressImagePage() {
  return (
    <SingleFileTool
      title="Compress image"
      slug="compress-image"
      description="Cut a picture's file size down with a quality you choose."
      endpoint="compress-image"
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
