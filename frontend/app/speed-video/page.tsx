"use client";

import { useState } from "react";

import { VIDEO_HINT } from "@/components/AudioControls";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, Slider, SubmitButton } from "@/components/ui";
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
  const [factor, setFactor] = useState(1);

  return (
    <>
      <Field
        label="Speed"
        hint="Below 1x slows the clip down; above 1x speeds it up. Audio pitch is preserved."
      >
        <Slider
          ariaLabel="Playback speed multiplier"
          value={factor}
          min={0.25}
          max={4}
          step={0.05}
          suffix="x"
          onChange={setFactor}
        />
      </Field>

      <SubmitButton
        label="APPLY SPEED"
        busy={busy}
        onClick={() => run({ factor })}
      />
    </>
  );
}

export default function SpeedVideoPage() {
  return (
    <SingleFileTool
      title="Speed control"
      slug="speed-video"
      description="Speed a clip up or slow it down, from 0.25x to 4x."
      endpoint="speed-video"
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
