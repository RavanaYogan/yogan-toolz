"use client";

import { useState } from "react";

import { AUDIO_ACCEPT, AUDIO_HINT, AudioFormatField, TimeWindow, durationOf } from "@/components/AudioControls";
import type { AudioFormat } from "@/components/AudioControls";
import SingleFileTool from "@/components/SingleFileTool";
import { SubmitButton } from "@/components/ui";
import { runTool } from "@/lib/api";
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
  const total = durationOf(file.details);
  const [start, setStart] = useState(0);
  const [length, setLength] = useState(Number(Math.min(total || 30, 30).toFixed(1)));
  const [format, setFormat] = useState<AudioFormat>("same");
  const clip = total ? Math.min(length, Math.max(total - start, 0.1)) : length;

  return (
    <>
      <TimeWindow
        label="Keep"
        total={total}
        start={start}
        length={clip}
        onStart={setStart}
        onLength={setLength}
      />
      <AudioFormatField value={format} onChange={setFormat} />
      <SubmitButton
        label="Cut audio"
        busy={busy}
        onClick={() => run({ start, duration: clip, format })}
      />
    </>
  );
}

export default function CutAudioPage() {
  return (
    <SingleFileTool
      title="Cut audio"
      slug="cut-audio"
      description="Keep just the part of a song or recording you want, in MP3, WAV, M4A or AAC."
      endpoint="cut-audio"
      kind="audio"
      accept={AUDIO_ACCEPT}
      uploadLabel="Upload your audio"
      uploadHint={AUDIO_HINT}
      onRun={runTool}
      controls={({ file, busy, run }) => (
        <Controls key={file.file_id} file={file} busy={busy} run={run} />
      )}
    />
  );
}
