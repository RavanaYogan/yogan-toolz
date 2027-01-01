"use client";

import { useState } from "react";

import { AUDIO_ACCEPT, AUDIO_HINT, AudioFormatField, durationOf } from "@/components/AudioControls";
import type { AudioFormat } from "@/components/AudioControls";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, Slider, SubmitButton } from "@/components/ui";
import { runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

type Mode = "parts" | "every";

const MAX_PARTS = 50;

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
  const [mode, setMode] = useState<Mode>("parts");
  const [parts, setParts] = useState(2);
  const [every, setEvery] = useState(Math.max(1, Math.min(60, Math.floor(total / 2) || 60)));
  const [format, setFormat] = useState<AudioFormat>("same");

  const resultCount = mode === "parts" ? parts : total ? Math.ceil(total / every) : 0;
  const tooMany = resultCount > MAX_PARTS;
  const tooFew = mode === "every" && total > 0 && resultCount < 2;

  return (
    <>
      <Field label="Split by">
        <RadioRow
          name="mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "parts", label: "Equal parts", hint: "Cut into a set number of same-length pieces." },
            { value: "every", label: "Fixed length", hint: "A new piece every so many seconds." },
          ]}
        />
      </Field>

      {mode === "parts" ? (
        <Field label="Number of parts" hint={total ? `About ${(total / parts).toFixed(1)}s each.` : undefined}>
          <Slider ariaLabel="Number of parts" value={parts} min={2} max={20} onChange={setParts} />
        </Field>
      ) : (
        <Field
          label="Part length"
          hint={resultCount ? `${resultCount} parts, the last one may be shorter.` : undefined}
        >
          <Slider
            ariaLabel="Part length in seconds"
            value={every}
            min={1}
            max={Math.max(2, Math.min(600, Math.floor(total) || 600))}
            suffix="s"
            onChange={setEvery}
          />
        </Field>
      )}

      <AudioFormatField value={format} onChange={setFormat} />
      <SubmitButton
        label="Split audio"
        busy={busy}
        disabled={tooMany || tooFew}
        onClick={() => run({ mode, parts, every_seconds: every, format })}
      />
      {(tooMany || tooFew) && (
        <p className="mt-3 text-center text-sm text-muted">
          {tooMany ? `That makes more than ${MAX_PARTS} parts. Pick a longer length.` : "The part length covers the whole file."}
        </p>
      )}
    </>
  );
}

export default function SplitAudioPage() {
  return (
    <SingleFileTool
      title="Split audio"
      slug="split-audio"
      description="Break a long recording into equal parts, or one part every few minutes."
      endpoint="split-audio"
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
