"use client";

import { useState } from "react";
import { Repeat, Rewind, Sparkles } from "lucide-react";

import { VIDEO_HINT } from "@/components/AudioControls";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, Slider, SubmitButton, Toggle } from "@/components/ui";
import { VIDEO_ACCEPT, runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

type Dither = "sierra2_4a" | "bayer" | "none";
type Motion = "forward" | "reverse" | "boomerang";

const MAX_CLIP_SECONDS = 60;

/** Rough output size, so a 40 MB GIF is a choice and not a surprise. */
function estimateBytes(
  width: number,
  fps: number,
  seconds: number,
  colors: number,
  motion: Motion,
  aspect: number,
): number {
  const frames = fps * seconds * (motion === "boomerang" ? 2 : 1);
  const height = width * aspect;
  // ~0.16 bytes per pixel after LZW on typical footage, scaled by palette depth.
  const perFrame = width * height * 0.16 * (Math.log2(colors) / 8);
  return frames * perFrame;
}

function formatSize(bytes: number): string {
  if (bytes > 1024 * 1024) return `~${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `~${Math.max(Math.round(bytes / 1024), 1)} KB`;
}

function Controls({
  file,
  busy,
  run,
}: {
  file: UploadedFile;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
}) {
  const sourceSeconds = Number(file.details?.duration_seconds ?? 0);
  // Height over width of the source, so the estimate is not stuck at 16:9.
  const [sourceW, sourceH] = (file.details?.resolution ?? "16x9")
    .split("x")
    .map(Number);
  const aspect = sourceW > 0 ? sourceH / sourceW : 0.5625;
  const cap = sourceSeconds
    ? Math.min(sourceSeconds, MAX_CLIP_SECONDS)
    : MAX_CLIP_SECONDS;

  const [start, setStart] = useState(0);
  const [length, setLength] = useState(Number(Math.min(cap, 5).toFixed(1)));
  const [fps, setFps] = useState(15);
  const [width, setWidth] = useState(480);
  const [colors, setColors] = useState(256);
  const [dither, setDither] = useState<Dither>("sierra2_4a");
  const [motion, setMotion] = useState<Motion>("forward");
  const [loop, setLoop] = useState(true);

  const maxStart = Math.max(sourceSeconds - 0.5, 0);
  const maxLength = Math.min(
    MAX_CLIP_SECONDS,
    sourceSeconds ? Math.max(sourceSeconds - start, 0.5) : MAX_CLIP_SECONDS,
  );
  const clip = Math.min(length, maxLength);
  const estimate = estimateBytes(width, fps, clip, colors, motion, aspect);

  // Two frames is the floor for an animation; the API refuses anything less, so
  // do not let the form ask for it.
  const frames = Math.floor(clip * fps);
  const tooShort = frames < 2;

  return (
    <>
      {sourceSeconds > 0 && (
        <Field
          label="Trim"
          hint={`Source is ${sourceSeconds.toFixed(1)}s. Clips are capped at ${MAX_CLIP_SECONDS}s.`}
        >
          <div className="space-y-2">
            <Slider
              ariaLabel="Start time in seconds"
              value={start}
              min={0}
              max={Number(maxStart.toFixed(1)) || 0.5}
              step={0.1}
              suffix="s in"
              onChange={(next) => setStart(Number(next.toFixed(1)))}
            />
            <Slider
              ariaLabel="Clip length in seconds"
              value={clip}
              min={0.1}
              max={Number(maxLength.toFixed(1))}
              step={0.1}
              suffix="s long"
              onChange={(next) => setLength(Number(next.toFixed(1)))}
            />
          </div>
        </Field>
      )}

      <Field label="Width" hint="Height follows the source aspect ratio.">
        <Slider
          ariaLabel="Output width in pixels"
          value={width}
          min={120}
          max={1280}
          step={20}
          suffix="px"
          onChange={setWidth}
        />
      </Field>

      <Field label="Frame rate" hint="Above 24 fps a GIF gets big fast.">
        <Slider
          ariaLabel="Frames per second"
          value={fps}
          min={5}
          max={30}
          suffix=" fps"
          onChange={setFps}
        />
      </Field>

      <Field label="Colours" hint="Fewer colours, smaller file, more banding.">
        <Slider
          ariaLabel="Maximum colours in the palette"
          value={colors}
          min={8}
          max={256}
          step={8}
          suffix=" max"
          onChange={setColors}
        />
      </Field>

      <Field label="Motion">
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { value: "forward", label: "Forward", icon: Sparkles },
              { value: "reverse", label: "Reverse", icon: Rewind },
              { value: "boomerang", label: "Boomerang", icon: Repeat },
            ] as const
          ).map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={motion === value}
              onClick={() => setMotion(value)}
              className={`flex flex-col items-center gap-2 rounded-2xl px-3 py-4 text-xs font-medium transition-all duration-300 ${
                motion === value
                  ? "bg-accent/[0.1] text-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.24),inset_0_0_0_1px_rgb(var(--accent-rgb)/0.5),0_14px_30px_-20px_rgb(var(--accent-rgb)/0.9)]"
                  : "bg-ink/[0.035] text-muted shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.12)] hover:bg-accent/[0.07]"
              }`}
            >
              <Icon size={17} aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </Field>

      <Field label="Dithering">
        <RadioRow
          name="dither"
          value={dither}
          onChange={setDither}
          options={[
            {
              value: "sierra2_4a",
              label: "Sierra",
              hint: "Best for photos and gradients. The safe default.",
            },
            {
              value: "bayer",
              label: "Bayer",
              hint: "Ordered pattern. Compresses smaller, slightly retro.",
            },
            {
              value: "none",
              label: "None",
              hint: "Flat bands. Cleanest for screencasts and line art.",
            },
          ]}
        />
      </Field>

      <Field label="Playback">
        <Toggle
          checked={loop}
          label="Loop forever"
          hint="Off plays the animation once and stops."
          onChange={setLoop}
        />
      </Field>

      <div className="glass mb-5 flex items-center justify-between px-4 py-3 text-sm">
        <span className="text-muted">Estimated output</span>
        <span className="font-mono tabular-nums">
          {formatSize(estimate)}
          <span className="ml-2 text-faint">
            {Math.round(fps * clip * (motion === "boomerang" ? 2 : 1))} frames
          </span>
        </span>
      </div>

      {tooShort && (
        <p className="mb-4 text-sm text-accent">
          {clip.toFixed(1)}s at {fps} fps is {frames} frame
          {frames === 1 ? "" : "s"}. Lengthen the clip or raise the frame rate.
        </p>
      )}

      <SubmitButton
        label="CONVERT TO GIF"
        busy={busy}
        disabled={tooShort}
        onClick={() =>
          run({
            start,
            duration: clip,
            fps,
            width,
            max_colors: colors,
            dither,
            loop,
            reverse: motion === "reverse",
            boomerang: motion === "boomerang",
          })
        }
      />
    </>
  );
}

export default function VideoToGifPage() {
  return (
    <SingleFileTool
      title="Video to GIF"
      slug="video-to-gif"
      description="Turn a clip into a looping GIF. Trim it, size it, and pick how it moves."
      endpoint="video-to-gif"
      kind="video"
      accept={VIDEO_ACCEPT}
      uploadLabel="Upload your video"
      uploadHint={VIDEO_HINT}
      onRun={runTool}
      controls={({ file, busy, run }) => (
        // Keyed on the upload so the sliders re-derive their limits from a new
        // video's duration instead of keeping the previous one's.
        <Controls key={file.file_id} file={file} busy={busy} run={run} />
      )}
    />
  );
}
