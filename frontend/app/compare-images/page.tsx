"use client";

import { useState } from "react";
import { ArrowLeftRight } from "lucide-react";

import CompletedState from "@/components/CompletedState";
import ToolShell from "@/components/ToolShell";
import UploadZone from "@/components/UploadZone";
import { Field, SubmitButton, TextInput } from "@/components/ui";
import { ApiError, IMAGE_ACCEPT, imagePreviewUrl, runTool, uploadFile, uploadStatus } from "@/lib/api";
import type { ProcessResult, UploadedFile } from "@/lib/api";

type Picked = UploadedFile & { previewUrl: string };

/** Must match MAX_LABEL_LENGTH in the backend's image_compare processor. */
const MAX_LABEL_LENGTH = 60;

function Slot({
  title,
  image,
  busy,
  percent,
  onFile,
  onClear,
}: {
  title: string;
  image: Picked | null;
  busy: boolean;
  percent: number;
  onFile: (file: File) => void;
  onClear: () => void;
}) {
  if (!image) {
    return (
      <UploadZone
        label={busy ? uploadStatus(percent) : title}
        accept={IMAGE_ACCEPT}
        disabled={busy}
        hint="JPG, PNG, WEBP, TIFF, BMP or HEIC"
        onFiles={(files) => onFile(files[0])}
      />
    );
  }

  return (
    <div className="glass p-3">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
        <span className="min-w-0 truncate">
          <span className="text-faint">{title} · </span>
          {image.filename}
        </span>
        <button
          type="button"
          aria-label={`Remove ${image.filename}`}
          disabled={busy}
          onClick={onClear}
          className="px-2 text-faint transition-colors hover:text-accent disabled:opacity-25"
        >
          ✕
        </button>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image.previewUrl}
        alt={image.filename}
        className="h-72 w-full rounded-lg object-contain"
      />
    </div>
  );
}

export default function CompareImagesPage() {
  const [left, setLeft] = useState<Picked | null>(null);
  const [right, setRight] = useState<Picked | null>(null);
  const [leftLabel, setLeftLabel] = useState("");
  const [rightLabel, setRightLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  async function pick(file: File, setSide: (image: Picked | null) => void) {
    setError(null);
    setBusy(true);
    try {
      const uploaded = await uploadFile(file, "image", setPercent);
      setSide({ ...uploaded, previewUrl: await imagePreviewUrl(file, uploaded) });
    } catch (uploadError) {
      setError(
        uploadError instanceof ApiError
          ? uploadError.message
          : "Upload failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  function clear(image: Picked | null, setSide: (image: Picked | null) => void) {
    if (image) URL.revokeObjectURL(image.previewUrl);
    setSide(null);
  }

  function swap() {
    setLeft(right);
    setRight(left);
    setLeftLabel(rightLabel);
    setRightLabel(leftLabel);
  }

  async function compare() {
    if (!left || !right) return;
    setError(null);
    setBusy(true);
    try {
      setResult(
        await runTool("compare-images", {
          left_file_id: left.file_id,
          right_file_id: right.file_id,
          left_label: leftLabel,
          right_label: rightLabel,
        }),
      );
    } catch (runError) {
      setError(
        runError instanceof ApiError
          ? runError.message
          : "Processing failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    clear(left, setLeft);
    clear(right, setRight);
    setResult(null);
    setError(null);
  }

  return (
    <ToolShell
      title="Compare images"
      slug="compare-images"
      description="Put two images side by side, with your own small label on each."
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
          <div className="grid gap-4 sm:grid-cols-2">
            <Slot
              title="Left image"
              image={left}
              busy={busy}
              percent={percent}
              onFile={(file) => pick(file, setLeft)}
              onClear={() => clear(left, setLeft)}
            />
            <Slot
              title="Right image"
              image={right}
              busy={busy}
              percent={percent}
              onFile={(file) => pick(file, setRight)}
              onClear={() => clear(right, setRight)}
            />
          </div>

          <button
            type="button"
            onClick={swap}
            disabled={busy || (!left && !right)}
            className="btn-ghost mx-auto mt-4 flex items-center gap-2 px-4 py-2 text-sm disabled:opacity-40"
          >
            <ArrowLeftRight size={15} aria-hidden />
            Swap sides
          </button>

          <div className="mt-8">
            <Field
              label="Labels (optional)"
              hint="Any words you like, shown small in the top corner of each image: left label top-left, right label top-right. Leave a box empty for no label."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <TextInput
                  ariaLabel="Left label"
                  value={leftLabel}
                  placeholder="Left image label"
                  onChange={(value) => setLeftLabel(value.slice(0, MAX_LABEL_LENGTH))}
                />
                <TextInput
                  ariaLabel="Right label"
                  value={rightLabel}
                  placeholder="Right image label"
                  onChange={(value) => setRightLabel(value.slice(0, MAX_LABEL_LENGTH))}
                />
              </div>
            </Field>

            <SubmitButton
              label="COMPARE IMAGES"
              busy={busy}
              disabled={!left || !right}
              onClick={compare}
            />
            {(!left || !right) && (
              <p className="mt-3 text-center text-sm text-muted">
                Add both images to compare them.
              </p>
            )}
          </div>
        </div>
      )}
    </ToolShell>
  );
}
