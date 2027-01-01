"use client";

import { SubmitButton } from "@/components/ui";
import SingleFileTool from "@/components/SingleFileTool";
import { VIDEO_ACCEPT, runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

const MAX_SECONDS = 20;

function Controls({
  file,
  busy,
  run,
}: {
  file: UploadedFile;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
}) {
  const seconds = Number(file.details?.duration_seconds ?? 0);
  const tooLong = seconds > MAX_SECONDS;

  return (
    <>
      <p className="mb-5 text-sm text-muted">
        Plays the clip end to front, audio included. Reversing holds every
        frame in memory at once, so clips are capped at {MAX_SECONDS}s — trim
        first if yours is longer.
      </p>

      {tooLong && (
        <p className="mb-4 text-sm text-accent">
          This clip is {seconds.toFixed(1)}s. Trim it to {MAX_SECONDS}s or
          less first.
        </p>
      )}

      <SubmitButton
        label="Reverse video"
        busy={busy}
        disabled={tooLong}
        onClick={() => run({})}
      />
    </>
  );
}

export default function ReverseVideoPage() {
  return (
    <SingleFileTool
      title="Reverse video"
      slug="reverse-video"
      description="Play a short clip backwards, sound included."
      endpoint="reverse-video"
      kind="video"
      accept={VIDEO_ACCEPT}
      uploadLabel="Upload your video"
      uploadHint={`MP4, MOV, WEBM, MKV, AVI. Up to ${MAX_SECONDS}s of footage.`}
      onRun={runTool}
      controls={({ file, busy, run }) => (
        <Controls key={file.file_id} file={file} busy={busy} run={run} />
      )}
    />
  );
}
