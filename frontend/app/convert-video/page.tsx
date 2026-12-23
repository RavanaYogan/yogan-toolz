"use client";

import { useState } from "react";

import LocalVideoButton from "@/components/LocalVideoButton";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow } from "@/components/ui";
import { VIDEO_ACCEPT } from "@/lib/api";
import { isOverUploadLimit } from "@/lib/localVideo";
import type { LocalFormat } from "@/lib/localVideo";
import { MAX_VIDEO_MB } from "@/lib/site";
import { useLocalVideo } from "@/lib/useLocalVideo";

type Format = LocalFormat | "avi";

const FORMATS: { value: Format; label: string; hint: string }[] = [
  { value: "mp4", label: "MP4", hint: "H.264 + AAC. Plays everywhere." },
  { value: "mov", label: "MOV", hint: "H.264 + AAC in a QuickTime container." },
  { value: "mkv", label: "MKV", hint: "H.264 + AAC in a Matroska container." },
  { value: "webm", label: "WEBM", hint: "VP9 + Opus. Smaller, built for the web." },
  { value: "avi", label: "AVI", hint: "MPEG-4 + MP3, for older software." },
];

function Controls({
  busy,
  run,
  localFormats,
  percent,
  onCancel,
}: {
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
  /** What this browser can write; null when the server converts. */
  localFormats: Format[] | null;
  /** How far converting in this browser is, or null when it does not run. */
  percent: number | null;
  onCancel: () => void;
}) {
  const [format, setFormat] = useState<Format>("mp4");
  const offered = FORMATS.filter(({ value }) => !localFormats || localFormats.includes(value));
  const missing = FORMATS.filter((option) => !offered.includes(option)).map(({ label }) => label);

  return (
    <>
      <Field
        label="Output format"
        hint={
          missing.length > 0
            ? `${missing.join(" and ")} can only be made on the server, from videos up to ${MAX_VIDEO_MB} MB.`
            : undefined
        }
      >
        <RadioRow name="format" value={format} onChange={setFormat} options={offered} />
      </Field>

      <LocalVideoButton
        label="CONVERT VIDEO"
        busyVerb="Converting"
        busy={busy}
        percent={percent}
        note={
          localFormats
            ? "Converted on your device. This video is not uploaded. Keep this tab open."
            : undefined
        }
        onRun={() => run({ format })}
        onCancel={onCancel}
      />
    </>
  );
}

export default function ConvertVideoPage() {
  const { local, percent, openLocally, onRun, cancel } = useLocalVideo({
    work: (video, payload, onProgress, signal) =>
      video.convert(payload.format as LocalFormat, onProgress, signal),
    // The server's encoder makes smaller files at the same quality, so it gets all it takes.
    wants: isOverUploadLimit,
  });

  return (
    <SingleFileTool
      title="Convert video"
      slug="convert-video"
      description="Switch between MP4, WEBM, MOV, MKV and AVI."
      endpoint="convert-video"
      kind="video"
      accept={VIDEO_ACCEPT}
      uploadLabel="Upload your video"
      uploadHint={`Any video up to ${MAX_VIDEO_MB} MB. Most larger MP4, MOV, MKV and WEBM videos are converted on your device, with no upload.`}
      openLocally={openLocally}
      onRun={onRun}
      controls={({ file, busy, run }) => (
        <Controls
          key={file.file_id}
          busy={busy}
          run={run}
          localFormats={local?.formats ?? null}
          percent={percent}
          onCancel={cancel}
        />
      )}
    />
  );
}
