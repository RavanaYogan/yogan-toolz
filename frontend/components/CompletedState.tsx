"use client";

import { Download, RotateCcw } from "lucide-react";

import BeforeAfter from "@/components/BeforeAfter";
import MarkdownPreview from "@/components/MarkdownPreview";
import { DoneDoodle } from "@/components/Doodles";
import ZoomableImage from "@/components/ZoomableImage";
import { downloadUrl, previewUrl } from "@/lib/api";
import type { ProcessResult } from "@/lib/api";

type Props = {
  result: ProcessResult;
  onReset: () => void;
  /**
   * The input as the browser already holds it, for a before-and-after view.
   * Absent for the tools whose input is not a picture.
   */
  beforeUrl?: string | null;
  /**
   * A still to show in place of a media player. Used where playing the result
   * back would mean streaming the whole file again for no benefit — a
   * downloaded video is hundreds of megabytes, and a thumbnail already says
   * what it is.
   */
  previewImage?: string | null;
};

const PREVIEWABLE_IMAGE = [".gif", ".jpg", ".jpeg", ".png", ".webp", ".bmp"];
/** Results whose transparency is the point, so a flat backdrop would lie. */
const ALPHA_CAPABLE = [".png", ".webp", ".gif"];
const PREVIEWABLE_VIDEO = [".mp4", ".webm", ".mov", ".mkv"];
const PREVIEWABLE_AUDIO = [".mp3", ".wav", ".m4a", ".aac"];

function summarise(result: ProcessResult): string {
  if (result.file_count !== null) {
    return `${result.file_count} ${result.file_count === 1 ? "file" : "files"} in a ZIP`;
  }
  // An encrypted result reports 0 pages — they cannot be counted without the
  // password. Say nothing rather than claim "0 pages"; details carry the truth.
  if (result.page_count) {
    return `${result.page_count} ${result.page_count === 1 ? "page" : "pages"}`;
  }
  return "";
}

export default function CompletedState({
  result,
  onReset,
  beforeUrl,
  previewImage,
}: Props) {
  const summary = summarise(result);
  const details = Object.entries(result.details ?? {});
  const name = result.filename.toLowerCase();
  // A supplied still replaces every player: it is the caller saying the result
  // is too big to be worth re-fetching just to look at.
  const still = previewImage ?? null;
  const previewableImage =
    !still && PREVIEWABLE_IMAGE.some((suffix) => name.endsWith(suffix));
  const previewableVideo =
    !still && PREVIEWABLE_VIDEO.some((suffix) => name.endsWith(suffix));
  const previewableAudio =
    !still && PREVIEWABLE_AUDIO.some((suffix) => name.endsWith(suffix));
  const checkerboard = ALPHA_CAPABLE.some((suffix) => name.endsWith(suffix));
  const output = result.local_url ?? previewUrl(result.result_id, result.download_token);

  return (
    <div className="glass rise overflow-hidden p-10 text-center">
      <div className="mb-6 flex justify-center">
        <span
          className="tile h-16 w-16"
          style={{
            ["--tile-tint" as string]: "#dcfce7",
            ["--tile-ink" as string]: "#15803d",
            ["--tile-glow" as string]: "#86efac",
          }}
        >
          <DoneDoodle size={48} aria-hidden />
        </span>
      </div>

      <h2 className="text-2xl font-semibold tracking-tight">Processing complete</h2>
      <p className="mt-2 text-sm text-muted">
        {result.filename}
        {summary && ` · ${summary}`}
      </p>

      {still && (
        <div className="mx-auto mt-7 max-w-sm overflow-hidden rounded-2xl shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.15)]">
          {/* eslint-disable-next-line @next/next/no-img-element -- an inlined
              data URI from our own API, not a build-time asset. */}
          <img
            src={still}
            alt={`Preview of ${result.filename}`}
            className="aspect-video w-full object-cover"
          />
        </div>
      )}

      {/* A visible or playable result is worth showing: it is the whole
          point of the tool. With the input to hand, show the change rather
          than just the outcome. */}
      {previewableImage && (
        <div className="mx-auto mt-7 max-w-xl">
          {beforeUrl ? (
            <BeforeAfter
              key={`${beforeUrl}|${output}`}
              beforeSrc={beforeUrl}
              afterSrc={output}
              afterAlt={`Preview of ${result.filename}`}
              checkerboard={checkerboard}
            />
          ) : (
            <ZoomableImage
              key={output}
              src={output}
              alt={`Preview of ${result.filename}`}
              checkerboard={checkerboard}
            />
          )}
        </div>
      )}

      {previewableVideo && (
        <div className="mx-auto mt-7 max-w-sm overflow-hidden rounded-2xl bg-ink/[0.04] p-2 shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.15)]">
          <video src={output} controls className="mx-auto max-h-72 w-auto rounded-xl" />
        </div>
      )}

      {previewableAudio && (
        <div className="mx-auto mt-7 max-w-sm">
          <audio src={output} controls className="w-full" />
        </div>
      )}

      {details.length > 0 && (
        <dl className="mx-auto mt-7 max-w-xs space-y-2 text-sm">
          {details.map(([label, value]) => (
            <div
              key={label}
              className="flex justify-between gap-4 rounded-xl bg-ink/[0.04] px-3.5 py-2 shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.11)]"
            >
              <dt className="text-muted">{label}</dt>
              <dd className="font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {result.text && (
        <MarkdownPreview
          markdown={result.text}
          filename={result.filename.replace(/\.[^.]+$/, "") + ".md"}
        />
      )}

      <div className="mt-8 flex flex-col items-center gap-3">
        <a
          href={result.local_url ?? downloadUrl(result.result_id, result.download_token)}
          download={result.local_url ? result.filename : undefined}
          className="btn-liquid flex w-full max-w-xs items-center justify-center gap-2 px-8 py-4 font-semibold"
        >
          <Download size={18} aria-hidden />
          Download result
        </a>
        <button
          type="button"
          onClick={onReset}
          className="btn-ghost inline-flex items-center gap-1.5 px-4 py-2 text-sm text-muted transition-colors hover:text-foreground"
        >
          <RotateCcw size={13} aria-hidden />
          Process another file
        </button>
      </div>
    </div>
  );
}
