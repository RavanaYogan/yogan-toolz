"use client";

import { useState } from "react";

import { AUDIO_ACCEPT, AUDIO_HINT, AudioFormatField } from "@/components/AudioControls";
import type { AudioFormat } from "@/components/AudioControls";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, Slider, SubmitButton } from "@/components/ui";
import { runTool } from "@/lib/api";

const PRESETS = [50, 75, 125, 150, 200];

function Controls({ busy, run }: { busy: boolean; run: (payload: Record<string, unknown>) => void }) {
  const [percent, setPercent] = useState(150);
  const [format, setFormat] = useState<AudioFormat>("same");

  return (
    <>
      <Field
        label="Volume"
        hint={percent > 100 ? "Peaks are held under full scale, so a boost never clips." : "100% is unchanged."}
      >
        <Slider ariaLabel="Volume in percent" value={percent} min={10} max={400} step={5} suffix="%" onChange={setPercent} />
        <div className="mt-2.5 flex flex-wrap gap-2">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={percent === preset}
              onClick={() => setPercent(preset)}
              className={`btn-ghost px-3 py-1.5 text-xs font-medium ${percent === preset ? "text-accent" : ""}`}
            >
              {preset}%
            </button>
          ))}
        </div>
      </Field>
      <AudioFormatField value={format} onChange={setFormat} />
      <SubmitButton label="Change volume" busy={busy} onClick={() => run({ percent, format })} />
    </>
  );
}

export default function AudioVolumePage() {
  return (
    <SingleFileTool
      title="Change volume"
      slug="audio-volume"
      description="Make a recording louder or quieter, from 10% up to 400%."
      endpoint="audio-volume"
      kind="audio"
      accept={AUDIO_ACCEPT}
      uploadLabel="Upload your audio"
      uploadHint={AUDIO_HINT}
      onRun={runTool}
      controls={({ file, busy, run }) => <Controls key={file.file_id} busy={busy} run={run} />}
    />
  );
}
