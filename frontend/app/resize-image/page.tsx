"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, Slider, SubmitButton } from "@/components/ui";
import { IMAGE_ACCEPT, runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

type Mode = "fit" | "exact";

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

  const [mode, setMode] = useState<Mode>("fit");
  const [width, setWidth] = useState(sourceW);
  const [height, setHeight] = useState(sourceH);

  // In fit mode the tighter axis wins, so the preview follows the same rule
  // the backend applies rather than promising a size it will not produce.
  const scale = Math.min(width / sourceW, height / sourceH);
  const fitted: [number, number] = [
    Math.max(Math.round(sourceW * scale), 1),
    Math.max(Math.round(sourceH * scale), 1),
  ];
  const result = mode === "exact" ? [width, height] : fitted;

  return (
    <>
      <Field label="Mode">
        <RadioRow
          name="mode"
          value={mode}
          onChange={setMode}
          options={[
            {
              value: "fit",
              label: "Fit inside",
              hint: "Keeps the aspect ratio. The tighter side decides the scale.",
            },
            {
              value: "exact",
              label: "Exact size",
              hint: "Forces both dimensions. Will stretch the picture.",
            },
          ]}
        />
      </Field>

      <Field label="Width" hint={`Source is ${sourceW}x${sourceH}.`}>
        <Slider
          ariaLabel="Target width in pixels"
          value={width}
          min={1}
          max={Math.max(sourceW * 2, 200)}
          suffix="px"
          onChange={setWidth}
        />
      </Field>

      <Field label="Height">
        <Slider
          ariaLabel="Target height in pixels"
          value={height}
          min={1}
          max={Math.max(sourceH * 2, 200)}
          suffix="px"
          onChange={setHeight}
        />
      </Field>

      <div className="glass mb-5 flex items-center justify-between px-4 py-3 text-sm">
        <span className="text-muted">Output size</span>
        <span className="font-mono tabular-nums">
          {result[0]}x{result[1]}
        </span>
      </div>

      <SubmitButton
        label="Resize image"
        busy={busy}
        onClick={() => run({ width, height, mode })}
      />
    </>
  );
}

export default function ResizeImagePage() {
  return (
    <SingleFileTool
      title="Resize image"
      slug="resize-image"
      description="Scale a picture to an exact size, or fit it inside a box."
      endpoint="resize-image"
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
