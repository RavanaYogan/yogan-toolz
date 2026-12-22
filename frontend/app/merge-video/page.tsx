"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Film, Plus, X } from "lucide-react";

import CompletedState from "@/components/CompletedState";
import { formatSeconds } from "@/components/SingleFileTool";
import ToolShell from "@/components/ToolShell";
import { ApiError, VIDEO_ACCEPT, mergeVideos, uploadFile, uploadStatus, videoFrames } from "@/lib/api";
import type { ProcessResult, UploadedFile } from "@/lib/api";

const MIN_FILES = 2;
const MAX_FILES = 20;

/** One numbered place in the merge order: empty, uploading, or holding a clip. */
type Slot = {
  key: number;
  file: UploadedFile | null;
  uploading: boolean;
  percent: number;
  /** A still from the clip, read by the server so every format gets one. */
  thumbnail: string | null;
};

function clipSummary(file: UploadedFile): string {
  const seconds = Number(file.details?.duration_seconds ?? 0);
  const parts = [
    seconds ? formatSeconds(seconds) : null,
    file.details?.resolution ?? null,
    file.details?.fps ? `${Math.round(Number(file.details.fps))} fps` : null,
  ].filter(Boolean);
  return parts.join(" · ") || "Video";
}

export default function MergeVideoPage() {
  const nextKey = useRef(2);
  const [slots, setSlots] = useState<Slot[]>([
    { key: 0, file: null, uploading: false, percent: 0, thumbnail: null },
    { key: 1, file: null, uploading: false, percent: 0, thumbnail: null },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);
  const [dropTarget, setDropTarget] = useState<number | null>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const pickingFor = useRef<number | null>(null);

  function emptySlot(): Slot {
    return { key: nextKey.current++, file: null, uploading: false, percent: 0, thumbnail: null };
  }

  function patchSlot(key: number, patch: Partial<Slot>) {
    setSlots((current) => current.map((slot) => (slot.key === key ? { ...slot, ...patch } : slot)));
  }

  async function uploadInto(key: number, file: File) {
    patchSlot(key, { uploading: true, percent: 0, file: null, thumbnail: null });
    try {
      const uploaded = await uploadFile(file, "video", (percent) => patchSlot(key, { percent }));
      patchSlot(key, { uploading: false, file: uploaded });
      const seconds = Number(uploaded.details?.duration_seconds ?? 0);
      const [still] = await videoFrames(uploaded.file_id, [Math.min(seconds / 2, 1)], 320).catch(
        () => [null],
      );
      patchSlot(key, { thumbnail: still });
    } catch (uploadError) {
      patchSlot(key, { uploading: false });
      setError(
        uploadError instanceof ApiError
          ? uploadError.message.startsWith(file.name)
            ? uploadError.message
            : `${file.name}: ${uploadError.message}`
          : "Upload failed. Please try again.",
      );
    }
  }

  /** The first file fills the chosen slot, the rest the empty slots after it, then new ones. */
  function placeFiles(key: number, files: File[]) {
    if (files.length === 0) return;
    setError(null);
    const index = slots.findIndex((slot) => slot.key === key);
    const targets = [
      key,
      ...slots
        .slice(index + 1)
        .filter((slot) => !slot.file && !slot.uploading)
        .map((slot) => slot.key),
    ].slice(0, files.length);
    const lastTarget = slots.findIndex((slot) => slot.key === targets[targets.length - 1]);
    const room = MAX_FILES - slots.length;
    const added = files
      .slice(targets.length, targets.length + room)
      .map(() => emptySlot());
    if (added.length > 0) {
      setSlots((current) => {
        const next = [...current];
        next.splice(lastTarget + 1, 0, ...added);
        return next;
      });
    }
    if (files.length - targets.length > room) setError(`Merge takes at most ${MAX_FILES} videos.`);
    [...targets, ...added.map((slot) => slot.key)].forEach((slotKey, position) =>
      uploadInto(slotKey, files[position]),
    );
  }

  function openPicker(key: number) {
    pickingFor.current = key;
    pickerRef.current?.click();
  }

  function addSlot() {
    const slot = emptySlot();
    setSlots((current) => [...current, slot]);
    openPicker(slot.key);
  }

  function removeSlot(key: number) {
    setSlots((current) => {
      const remaining = current.filter((slot) => slot.key !== key);
      // Always keep two places to fill, the least a merge needs.
      while (remaining.length < MIN_FILES) remaining.push(emptySlot());
      return remaining;
    });
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= slots.length) return;
    setSlots((current) => {
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }

  async function handleMerge() {
    setError(null);
    setBusy(true);
    try {
      const ids = slots.flatMap((slot) => (slot.file ? [slot.file.file_id] : []));
      setResult(await mergeVideos(ids));
    } catch (mergeError) {
      setError(
        mergeError instanceof ApiError ? mergeError.message : "Merge failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    nextKey.current = 2;
    setSlots([
      { key: 0, file: null, uploading: false, percent: 0, thumbnail: null },
      { key: 1, file: null, uploading: false, percent: 0, thumbnail: null },
    ]);
    setResult(null);
    setError(null);
  }

  const filled = slots.filter((slot) => slot.file);
  const uploading = slots.some((slot) => slot.uploading);
  const totalSeconds = filled.reduce(
    (sum, slot) => sum + Number(slot.file?.details?.duration_seconds ?? 0),
    0,
  );

  return (
    <ToolShell
      title="Merge video"
      slug="merge-video"
      description="Join clips into one video, in the order you choose, at the quality you uploaded."
    >
      {error && (
        <p
          role="alert"
          className="mb-6 rounded-2xl bg-red-500/12 px-4 py-3.5 text-sm text-red-700 dark:text-red-200 shadow-[inset_0_0_0_1px_rgb(248_113_113/0.35)]"
        >
          {error}
        </p>
      )}

      {result ? (
        <CompletedState result={result} onReset={reset} />
      ) : (
        <div>
          <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {slots.map((slot, index) => (
              <li
                key={slot.key}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDropTarget(slot.key);
                }}
                onDragLeave={() => setDropTarget(null)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDropTarget(null);
                  placeFiles(slot.key, Array.from(event.dataTransfer.files));
                }}
                className={`glass rise relative flex flex-col overflow-hidden transition-shadow ${
                  dropTarget === slot.key ? "shadow-[inset_0_0_0_2px_rgb(var(--accent-rgb)/0.7)]" : ""
                }`}
              >
                <div className="flex items-center justify-between px-4 pt-3.5 pb-2.5">
                  <span className="text-sm font-medium">Video {index + 1}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Move video ${index + 1} earlier`}
                      disabled={index === 0 || busy}
                      onClick={() => move(index, index - 1)}
                      className="btn-ghost flex h-7 w-7 items-center justify-center disabled:opacity-25"
                    >
                      <ArrowLeft size={14} aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move video ${index + 1} later`}
                      disabled={index === slots.length - 1 || busy}
                      onClick={() => move(index, index + 1)}
                      className="btn-ghost flex h-7 w-7 items-center justify-center disabled:opacity-25"
                    >
                      <ArrowRight size={14} aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove video ${index + 1}`}
                      disabled={busy || slot.uploading}
                      onClick={() => removeSlot(slot.key)}
                      className="btn-ghost flex h-7 w-7 items-center justify-center text-muted hover:text-foreground disabled:opacity-25"
                    >
                      <X size={14} aria-hidden />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy || slot.uploading}
                  onClick={() => openPicker(slot.key)}
                  aria-label={
                    slot.file
                      ? `Replace video ${index + 1}, ${slot.file.filename}`
                      : `Choose video ${index + 1}`
                  }
                  className="group relative mx-4 mb-3 flex aspect-video items-center justify-center overflow-hidden rounded-xl bg-ink/[0.05] shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.12)] transition-colors hover:bg-ink/[0.08] disabled:cursor-wait"
                >
                  {slot.thumbnail ? (
                    // A data URL from the API; next/image adds nothing for it.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={slot.thumbnail} alt="" className="h-full w-full object-contain" />
                  ) : slot.file ? (
                    <Film size={28} className="text-faint" aria-hidden />
                  ) : (
                    <span className="flex flex-col items-center gap-2 text-sm text-muted">
                      <Plus size={22} aria-hidden />
                      {slot.uploading ? uploadStatus(slot.percent) : "Choose or drop a video"}
                    </span>
                  )}
                  {slot.uploading && (
                    <span className="absolute inset-0 animate-pulse bg-ink/[0.06]" aria-hidden />
                  )}
                </button>

                <div className="min-h-[3.25rem] px-4 pb-3.5">
                  {slot.file ? (
                    <>
                      <p className="truncate text-sm font-medium">{slot.file.filename}</p>
                      <p className="text-xs text-muted">{clipSummary(slot.file)}</p>
                    </>
                  ) : (
                    <p className="text-xs text-faint">
                      {slot.uploading ? "Please wait" : "Any format: MP4, MOV, MKV, AVI, WEBM, TS…"}
                    </p>
                  )}
                </div>
              </li>
            ))}

            {slots.length < MAX_FILES && (
              <li>
                <button
                  type="button"
                  onClick={addSlot}
                  disabled={busy}
                  aria-label="Add another video"
                  className="flex h-full min-h-48 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-ink/15 text-muted transition-colors hover:border-accent/60 hover:text-accent disabled:opacity-40"
                >
                  <Plus size={28} aria-hidden />
                  <span className="text-sm font-medium">Add video {slots.length + 1}</span>
                </button>
              </li>
            )}
          </ol>

          <input
            ref={pickerRef}
            type="file"
            accept={VIDEO_ACCEPT}
            multiple
            hidden
            onChange={(event) => {
              const target =
                pickingFor.current ?? slots.find((slot) => !slot.file && !slot.uploading)?.key;
              if (target !== undefined) {
                placeFiles(target, Array.from(event.target.files ?? []));
              }
              pickingFor.current = null;
              event.target.value = "";
            }}
          />

          <p className="mt-5 text-sm text-muted">
            {filled.length} of {slots.length} added
            {totalSeconds ? ` · ${formatSeconds(totalSeconds)} total` : ""}
          </p>
          <p className="mt-1 text-xs text-faint">
            Clips with the same format, size and frame rate are joined as they are, with no
            re-encode. Mixed clips are re-encoded once at near-lossless quality, at the largest
            clip&apos;s size and highest frame rate.
          </p>

          <button
            type="button"
            onClick={handleMerge}
            disabled={busy || uploading || filled.length < MIN_FILES}
            className="mt-8 w-full rounded-lg bg-accent px-8 py-4 text-lg font-semibold text-white transition-colors hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? "Merging…" : uploading ? "Uploading…" : "MERGE VIDEO"}
          </button>
          {!uploading && filled.length < MIN_FILES && (
            <p className="mt-3 text-center text-sm text-muted">
              Add at least {MIN_FILES - filled.length} more video
              {MIN_FILES - filled.length === 1 ? "" : "s"} to merge.
            </p>
          )}
        </div>
      )}
    </ToolShell>
  );
}
