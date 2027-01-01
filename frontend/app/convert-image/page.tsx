"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, Slider, SubmitButton } from "@/components/ui";
import { IMAGE_ACCEPT, runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

type Format = "jpg" | "png" | "webp" | "tiff" | "bmp";

const LOSSY: Format[] = ["jpg", "webp"];
const NO_ALPHA: Format[] = ["jpg", "bmp"];

function Controls({
  file,
  busy,
  run,
}: {
  file: UploadedFile;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
}) {
  const [format, setFormat] = useState<Format>("png");
  const [quality, setQuality] = useState(90);

  const sourceFormat = file.details?.image_format ?? "";
  const maybeTransparent = sourceFormat === "PNG" || sourceFormat === "WEBP";

  return (
    <>
      <Field label="Output format">
        <RadioRow
          name="format"
          value={format}
          onChange={setFormat}
          options={[
            { value: "png", label: "PNG", hint: "Lossless, keeps transparency." },
            { value: "jpg", label: "JPG", hint: "Small photos. No transparency." },
            { value: "webp", label: "WEBP", hint: "Smaller than both, keeps transparency." },
            { value: "tiff", label: "TIFF", hint: "Lossless, for print and archives." },
            { value: "bmp", label: "BMP", hint: "Uncompressed. Large, for old software." },
          ]}
        />
      </Field>

      {LOSSY.includes(format) && (
        <Field label="Quality" hint="Only applies to the lossy formats.">
          <Slider
            ariaLabel="Encoder quality"
            value={quality}
            min={1}
            max={100}
            onChange={setQuality}
          />
        </Field>
      )}

      {maybeTransparent && NO_ALPHA.includes(format) && (
        <p className="mb-5 text-sm text-accent">
          {format.toUpperCase()} has no transparency. Any transparent areas will
          come back white.
        </p>
      )}

      <SubmitButton
        label="Convert image"
        busy={busy}
        onClick={() => run({ image_format: format, quality })}
      />
    </>
  );
}

export default function ConvertImagePage() {
  return (
    <SingleFileTool
      title="Convert image"
      slug="convert-image"
      description="Move between JPG, PNG, WEBP, TIFF and BMP."
      endpoint="convert-image"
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
