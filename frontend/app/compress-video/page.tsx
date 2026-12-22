"use client";

import { useState } from "react";

import LocalVideoButton from "@/components/LocalVideoButton";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, Slider, Toggle } from "@/components/ui";
import { VIDEO_ACCEPT } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";
import { LOCAL_FILE_ID } from "@/lib/localVideo";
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
  /** How far compressing in this browser is, or null when it does not run. */
  percent: number | null;
  onCancel: () => void;
}) {
  const [crf, setCrf] = useState(28);
  const [resize, setResize] = useState(false);
  const [maxWidth, setMaxWidth] = useState(1280);

  return (
    <>
      <Field label="Quality" hint="Higher compresses harder; the picture softens above 32.">
        <Slider
          ariaLabel="Compression quality"
          value={crf}
          min={17}
          max={35}
          onChange={setCrf}
        />
      </Field>

      <Field label="Resize">
        <Toggle
          checked={resize}
          label="Downscale width"
          hint="Smaller frame, smaller file. Off keeps the source resolution."
          onChange={setResize}
        />
      </Field>

      {resize && (
        <Field label="Max width" hint="Height follows the source aspect ratio.">
          <Slider
            ariaLabel="Maximum output width in pixels"
            value={maxWidth}
            min={320}
            max={1920}
            step={40}
            suffix="px"
            onChange={setMaxWidth}
          />
        </Field>
      )}

      <LocalVideoButton
        label="COMPRESS VIDEO"
        busyVerb="Compressing"
        busy={busy}
        percent={percent}
        note={
          file.file_id === LOCAL_FILE_ID
            ? "Compressed on your device. This video is not uploaded. Keep this tab open."
            : undefined
        }
        onRun={() => run({ crf, max_width: resize ? maxWidth : null })}
        onCancel={onCancel}
      />
    </>
  );
}

export default function CompressVideoPage() {
  const { percent, openLocally, onRun, cancel } = useLocalVideo({
    work: (video, payload, onProgress, signal) =>
      video.compress(
        Number(payload.crf),
        payload.max_width === null ? null : Number(payload.max_width),
        onProgress,
        signal,
      ),
    // The server's encoder makes smaller files at the same quality, so it gets all it takes.
    wants: (file) => file.size > MAX_VIDEO_MB * 1024 * 1024,
  });

  return (
    <SingleFileTool
      title="Compress video"
      slug="compress-video"
      description="Shrink a video's file size without wrecking the picture."
      endpoint="compress-video"
      kind="video"
      accept={VIDEO_ACCEPT}
      uploadLabel="Upload your video"
      uploadHint={`Any video up to ${MAX_VIDEO_MB} MB. Most larger MP4, MOV, MKV and WEBM videos are compressed on your device, with no upload.`}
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
