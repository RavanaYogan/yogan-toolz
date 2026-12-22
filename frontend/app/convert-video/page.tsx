"use client";

import { useState } from "react";

import { VIDEO_HINT } from "@/components/AudioControls";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, SubmitButton } from "@/components/ui";
import { VIDEO_ACCEPT, runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

type Format = "mp4" | "mov" | "mkv" | "webm" | "avi";

function Controls({
  busy,
  run,
}: {
  file: UploadedFile;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
}) {
  const [format, setFormat] = useState<Format>("mp4");

  return (
    <>
      <Field label="Output format">
        <RadioRow
          name="format"
          value={format}
          onChange={setFormat}
          options={[
            { value: "mp4", label: "MP4", hint: "H.264 + AAC. Plays everywhere." },
            { value: "mov", label: "MOV", hint: "H.264 + AAC in a QuickTime container." },
            { value: "mkv", label: "MKV", hint: "H.264 + AAC in a Matroska container." },
            { value: "webm", label: "WEBM", hint: "VP9 + Opus. Smaller, built for the web." },
            { value: "avi", label: "AVI", hint: "MPEG-4 + MP3, for older software." },
          ]}
        />
      </Field>

      <SubmitButton
        label="CONVERT VIDEO"
        busy={busy}
        onClick={() => run({ format })}
      />
    </>
  );
}

export default function ConvertVideoPage() {
  return (
    <SingleFileTool
      title="Convert video"
      slug="convert-video"
      description="Switch between MP4, WEBM, MOV, MKV and AVI."
      endpoint="convert-video"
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
