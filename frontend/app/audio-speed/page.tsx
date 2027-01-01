"use client";

import { useState } from "react";

import { AUDIO_ACCEPT, AUDIO_HINT, AudioFormatField, durationOf } from "@/components/AudioControls";
import type { AudioFormat } from "@/components/AudioControls";
import SingleFileTool, { formatSeconds } from "@/components/SingleFileTool";
import { Field, Slider, SubmitButton } from "@/components/ui";
import { runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

const PRESETS = [0.5, 0.75, 1.25, 1.5, 2];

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
  const [factor, setFactor] = useState(1.5);
  const [format, setFormat] = useState<AudioFormat>("same");

  return (
    <>
      <Field
        label="Speed"
        hint={total ? `New length about ${formatSeconds(total / factor)}. Pitch stays the same.` : "Pitch stays the same."}
      >
        <Slider ariaLabel="Speed factor" value={factor} min={0.25} max={4} step={0.05} suffix="x" onChange={(next) => setFactor(Number(next.toFixed(2)))} />
        <div className="mt-2.5 flex flex-wrap gap-2">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={factor === preset}
              onClick={() => setFactor(preset)}
              className={`btn-ghost px-3 py-1.5 text-xs font-medium ${factor === preset ? "text-accent" : ""}`}
            >
              {preset}x
            </button>
          ))}
        </div>
      </Field>
      <AudioFormatField value={format} onChange={setFormat} />
      <SubmitButton
        label={factor < 1 ? "Slow down" : "Speed up"}
        busy={busy}
        disabled={factor === 1}
        onClick={() => run({ factor, format })}
      />
    </>
  );
}

export default function AudioSpeedPage() {
  return (
    <SingleFileTool
      title="Audio speed"
      slug="audio-speed"
      description="Speed audio up or slow it down, from 0.25x to 4x, without changing the pitch."
      endpoint="audio-speed"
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
