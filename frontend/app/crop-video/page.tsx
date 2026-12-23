"use client";

import { useState } from "react";

import LocalVideoButton from "@/components/LocalVideoButton";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, Slider } from "@/components/ui";
import { VIDEO_ACCEPT } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";
import { LOCAL_FILE_ID, isOverUploadLimit } from "@/lib/localVideo";
import { MAX_VIDEO_MB } from "@/lib/site";
import { useLocalVideo } from "@/lib/useLocalVideo";

function Controls({
  file,
  busy,
  run,
  percent,
  onCancel,
}: {
  file: UploadedFile;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
  /** How far cropping in this browser is, or null when it does not run. */
  percent: number | null;
  onCancel: () => void;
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

      <LocalVideoButton
        label="CROP VIDEO"
        busyVerb="Cropping"
        busy={busy}
        percent={percent}
        note={
          file.file_id === LOCAL_FILE_ID
            ? "Cropped on your device. This video is not uploaded. Keep this tab open."
            : undefined
        }
        onRun={() => run({ x, y, width: clampedWidth, height: clampedHeight })}
        onCancel={onCancel}
      />
    </>
  );
}

export default function CropVideoPage() {
  const { percent, openLocally, onRun, cancel } = useLocalVideo({
    work: (video, payload, onProgress, signal) =>
      video.crop(
        {
          left: Number(payload.x),
          top: Number(payload.y),
          width: Number(payload.width),
          height: Number(payload.height),
        },
        onProgress,
        signal,
      ),
    // The server's encoder makes smaller files at the same quality, so it gets all it takes.
    wants: isOverUploadLimit,
  });

  return (
    <SingleFileTool
      title="Crop video"
      slug="crop-video"
      description="Cut the frame down to the region that matters."
      endpoint="crop-video"
      kind="video"
      accept={VIDEO_ACCEPT}
      uploadLabel="Upload your video"
      uploadHint={`Any video up to ${MAX_VIDEO_MB} MB. Most larger MP4, MOV, MKV and WEBM videos are cropped on your device, with no upload.`}
      openLocally={openLocally}
      onRun={onRun}
      controls={({ file, busy, run }) => (
        <Controls
          key={file.file_id}
          file={file}
          busy={busy}
          run={run}
          percent={percent}
          onCancel={cancel}
        />
      )}
    />
  );
}
