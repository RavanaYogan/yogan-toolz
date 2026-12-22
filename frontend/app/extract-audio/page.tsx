"use client";

import { useState } from "react";

import { VIDEO_HINT } from "@/components/AudioControls";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, SubmitButton } from "@/components/ui";
import { VIDEO_ACCEPT, runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

type Format = "mp3" | "wav" | "aac" | "m4a";

function Controls({
  busy,
  run,
}: {
  file: UploadedFile;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
}) {
  const [format, setFormat] = useState<Format>("mp3");

  return (
    <>
      <Field label="Output format">
        <RadioRow
          name="format"
          value={format}
          onChange={setFormat}
          options={[
            { value: "mp3", label: "MP3", hint: "Small and universal. The safe default." },
            { value: "wav", label: "WAV", hint: "Uncompressed. Large, for editing further." },
            { value: "aac", label: "AAC", hint: "Better quality per byte than MP3." },
            { value: "m4a", label: "M4A", hint: "AAC in an MP4 audio container." },
          ]}
        />
      </Field>

      <SubmitButton
        label="EXTRACT AUDIO"
        busy={busy}
        onClick={() => run({ format })}
      />
    </>
  );
}

export default function ExtractAudioPage() {
  return (
    <SingleFileTool
      title="Extract audio"
      slug="extract-audio"
      description="Pull the soundtrack out of a video as MP3, WAV, AAC or M4A."
      endpoint="extract-audio"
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
