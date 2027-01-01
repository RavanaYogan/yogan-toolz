"use client";

import { useState } from "react";

import { AUDIO_ACCEPT, AUDIO_HINT, AudioFormatField, durationOf } from "@/components/AudioControls";
import type { AudioFormat } from "@/components/AudioControls";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, Slider, SubmitButton } from "@/components/ui";
import { runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

const MAX_FADE = 30;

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
  const limit = total ? Math.min(MAX_FADE, Number((total / 2).toFixed(1))) : MAX_FADE;
  const [fadeIn, setFadeIn] = useState(Math.min(2, limit));
  const [fadeOut, setFadeOut] = useState(Math.min(2, limit));
  const [format, setFormat] = useState<AudioFormat>("same");

  return (
    <>
      <Field label="Fade in" hint="0 leaves the start as it is.">
        <Slider ariaLabel="Fade in seconds" value={fadeIn} min={0} max={limit} step={0.5} suffix="s" onChange={setFadeIn} />
      </Field>
      <Field label="Fade out" hint="0 leaves the end as it is.">
        <Slider ariaLabel="Fade out seconds" value={fadeOut} min={0} max={limit} step={0.5} suffix="s" onChange={setFadeOut} />
      </Field>
      <AudioFormatField value={format} onChange={setFormat} />
      <SubmitButton
        label="Apply fades"
        busy={busy}
        disabled={fadeIn === 0 && fadeOut === 0}
        onClick={() => run({ fade_in: fadeIn, fade_out: fadeOut, format })}
      />
    </>
  );
}

export default function FadeAudioPage() {
  return (
    <SingleFileTool
      title="Fade in & out"
      slug="fade-audio"
      description="Ease a track in at the start and out at the end."
      endpoint="fade-audio"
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
