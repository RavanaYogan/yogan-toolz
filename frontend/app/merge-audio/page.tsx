"use client";

import { useState } from "react";

import { AUDIO_ACCEPT, AUDIO_HINT, AudioFormatField, durationOf } from "@/components/AudioControls";
import type { AudioFormat } from "@/components/AudioControls";
import MultiInputTool from "@/components/MultiInputTool";
import { formatSeconds } from "@/components/SingleFileTool";
import UploadSlot from "@/components/UploadSlot";
import { SubmitButton } from "@/components/ui";
import type { UploadedFile } from "@/lib/api";

const MIN_FILES = 2;
const MAX_FILES = 20;

export default function MergeAudioPage() {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [format, setFormat] = useState<Exclude<AudioFormat, "same">>("mp3");
  const total = files.reduce((sum, file) => sum + durationOf(file.details), 0);

  return (
    <MultiInputTool
      title="Merge audio"
      slug="merge-audio"
      description="Join several songs or recordings into one file, in the order you choose."
      endpoint="merge-audio"
      onReset={() => setFiles([])}
    >
      {({ busy, run, setError }) => (
        <>
          <UploadSlot
            title={files.length ? `${files.length} files · ${formatSeconds(total)} total` : "Recordings, in play order"}
            kind="audio"
            accept={AUDIO_ACCEPT}
            label="Upload your audio files"
            hint={AUDIO_HINT}
            multiple
            max={MAX_FILES}
            files={files}
            onChange={setFiles}
            onError={setError}
          />
          {files.length > 0 && (
            <>
              <AudioFormatField
                value={format}
                onChange={(next) => setFormat(next as Exclude<AudioFormat, "same">)}
                allowSame={false}
              />
              <SubmitButton
                label="Merge audio"
                busy={busy}
                disabled={files.length < MIN_FILES}
                onClick={() => run({ file_ids: files.map((file) => file.file_id), format })}
              />
              {files.length < MIN_FILES && (
                <p className="mt-3 text-center text-sm text-muted">Add at least one more file to merge.</p>
              )}
            </>
          )}
        </>
      )}
    </MultiInputTool>
  );
}
