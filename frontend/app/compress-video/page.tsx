"use client";

import { useState } from "react";

import { VIDEO_HINT } from "@/components/AudioControls";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, Slider, SubmitButton, Toggle } from "@/components/ui";
import { VIDEO_ACCEPT, runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

function Controls({
  busy,
  run,
}: {
  file: UploadedFile;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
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

      <SubmitButton
        label="COMPRESS VIDEO"
        busy={busy}
        onClick={() => run({ crf, max_width: resize ? maxWidth : null })}
      />
    </>
  );
}

export default function CompressVideoPage() {
  return (
    <SingleFileTool
      title="Compress video"
      slug="compress-video"
      description="Shrink a video's file size without wrecking the picture."
      endpoint="compress-video"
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
