"use client";

import { useState } from "react";

import { VIDEO_HINT } from "@/components/AudioControls";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, SubmitButton } from "@/components/ui";
import { VIDEO_ACCEPT, runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

type Angle = "90" | "180" | "270";

function Controls({
  busy,
  run,
}: {
  file: UploadedFile;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
}) {
  const [angle, setAngle] = useState<Angle>("90");

  return (
    <>
      <Field label="Rotation">
        <RadioRow
          name="angle"
          value={angle}
          onChange={setAngle}
          options={[
            { value: "90", label: "90° clockwise" },
            { value: "180", label: "180° (upside down)" },
            { value: "270", label: "270° clockwise (90° counter-clockwise)" },
          ]}
        />
      </Field>

      <SubmitButton
        label="ROTATE VIDEO"
        busy={busy}
        onClick={() => run({ angle: Number(angle) })}
      />
    </>
  );
}

export default function RotateVideoPage() {
  return (
    <SingleFileTool
      title="Rotate video"
      slug="rotate-video"
      description="Turn a sideways or upside-down clip the right way up."
      endpoint="rotate-video"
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
