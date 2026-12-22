"use client";

import { useState } from "react";

import { VIDEO_HINT } from "@/components/AudioControls";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, Slider, SubmitButton } from "@/components/ui";
import { VIDEO_ACCEPT, runTool } from "@/lib/api";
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
  const [sourceW, sourceH] = (file.details?.resolution ?? "1280x720")
    .split("x")
    .map(Number);

  const [x, setX] = useState(0);
  const [y, setY] = useState(0);
  const [width, setWidth] = useState(Math.max(Math.round(sourceW / 2), 2));
  const [height, setHeight] = useState(Math.max(Math.round(sourceH / 2), 2));

  const maxX = Math.max(sourceW - 2, 0);
  const maxY = Math.max(sourceH - 2, 0);
  const maxWidth = Math.max(sourceW - x, 2);
  const maxHeight = Math.max(sourceH - y, 2);
  const clampedWidth = Math.min(width, maxWidth);
  const clampedHeight = Math.min(height, maxHeight);

  return (
    <>
      <Field label="Position" hint={`Source is ${sourceW}x${sourceH}.`}>
        <div className="space-y-2">
          <Slider
            ariaLabel="Crop X position"
            value={x}
            min={0}
            max={maxX}
            suffix="px x"
            onChange={setX}
          />
          <Slider
            ariaLabel="Crop Y position"
            value={y}
            min={0}
            max={maxY}
            suffix="px y"
            onChange={setY}
          />
        </div>
      </Field>

      <Field label="Size">
        <div className="space-y-2">
          <Slider
            ariaLabel="Crop width"
            value={clampedWidth}
            min={2}
            max={maxWidth}
            suffix="px wide"
            onChange={setWidth}
          />
          <Slider
            ariaLabel="Crop height"
            value={clampedHeight}
            min={2}
            max={maxHeight}
            suffix="px tall"
            onChange={setHeight}
          />
        </div>
      </Field>

      <SubmitButton
        label="CROP VIDEO"
        busy={busy}
        onClick={() =>
          run({ x, y, width: clampedWidth, height: clampedHeight })
        }
      />
    </>
  );
}

export default function CropVideoPage() {
  return (
    <SingleFileTool
      title="Crop video"
      slug="crop-video"
      description="Cut the frame down to the region that matters."
      endpoint="crop-video"
      kind="video"
      accept={VIDEO_ACCEPT}
      uploadLabel="Upload your video"
      uploadHint={VIDEO_HINT}
      onRun={runTool}
      controls={({ file, busy, run }) => (
        <Controls key={file.file_id} file={file} busy={busy} run={run} />
      )}
    />
  );
}
