"use client";

import { Field, RadioRow, Slider } from "@/components/ui";
import { MAX_VIDEO_MB } from "@/lib/site";

export type AudioFormat = "same" | "mp3" | "wav" | "m4a" | "aac";

export const AUDIO_ACCEPT = "audio/*,video/*,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus,.wma";
export const AUDIO_HINT =
  "MP3, WAV, M4A, AAC, FLAC, OGG and anything else ffmpeg plays. Up to 100 MB.";
export const VIDEO_HINT = `MP4, MOV, WEBM, MKV, AVI and anything else ffmpeg reads. Up to ${MAX_VIDEO_MB} MB.`;

const FORMAT_OPTIONS: { value: AudioFormat; label: string; hint?: string }[] = [
  { value: "same", label: "Same as upload", hint: "MP3 when the upload's format cannot be written." },
  { value: "mp3", label: "MP3", hint: "Small and plays everywhere." },
  { value: "wav", label: "WAV", hint: "Uncompressed, for editing further." },
  { value: "m4a", label: "M4A", hint: "AAC in an MP4 container. Phones love it." },
  { value: "aac", label: "AAC", hint: "Raw AAC stream." },
];

/** The output format choice every audio tool offers. */
export function AudioFormatField({
  value,
  onChange,
  allowSame = true,
}: {
  value: AudioFormat;
  onChange: (value: AudioFormat) => void;
  allowSame?: boolean;
}) {
  return (
    <Field label="Output format">
      <RadioRow
        name="format"
        value={value}
        onChange={onChange}
        options={allowSame ? FORMAT_OPTIONS : FORMAT_OPTIONS.slice(1)}
      />
    </Field>
  );
}

/** Start and length sliders over a source of `total` seconds. */
export function TimeWindow({
  label,
  total,
  start,
  length,
  onStart,
  onLength,
}: {
  label: string;
  total: number;
  start: number;
  length: number;
  onStart: (value: number) => void;
  onLength: (value: number) => void;
}) {
  const maxStart = Math.max(total - 0.5, 0);
  const maxLength = total ? Math.max(total - start, 0.1) : 3600;

  return (
    <Field label={label} hint={total ? `Source is ${total.toFixed(1)}s long.` : undefined}>
      <div className="space-y-2">
        <Slider
          ariaLabel="Start time in seconds"
          value={start}
          min={0}
          max={Number(maxStart.toFixed(1)) || 0.5}
          step={0.1}
          suffix="s in"
          onChange={(next) => onStart(Number(next.toFixed(1)))}
        />
        <Slider
          ariaLabel="Length in seconds"
          value={Math.min(length, maxLength)}
          min={0.1}
          max={Number(maxLength.toFixed(1))}
          step={0.1}
          suffix="s long"
          onChange={(next) => onLength(Number(next.toFixed(1)))}
        />
      </div>
    </Field>
  );
}

/** Seconds of an uploaded file, 0 when the API did not report them. */
export function durationOf(details?: Record<string, string>): number {
  return Number(details?.duration_seconds ?? 0);
}
