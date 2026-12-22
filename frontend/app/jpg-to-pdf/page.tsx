"use client";

import { useRef, useState } from "react";

import CompletedState from "@/components/CompletedState";
import ToolShell from "@/components/ToolShell";
import UploadZone from "@/components/UploadZone";
import { Field, RadioRow } from "@/components/ui";
import { ApiError, runTool, uploadMany, uploadStatus } from "@/lib/api";
import type { ProcessResult, UploadedFile } from "@/lib/api";

const ACCEPT = "image/jpeg,image/png,image/webp,image/tiff,image/bmp,image/heic,image/heif,.heic,.heif";

type PageSize = "auto" | "a4" | "letter";
type Orientation = "auto" | "portrait" | "landscape";
type Margin = "none" | "small" | "large";

type Img = UploadedFile & { previewUrl: string };

export default function JpgToPdfPage() {
  const [images, setImages] = useState<Img[]>([]);
  const [pageSize, setPageSize] = useState<PageSize>("auto");
  const [orientation, setOrientation] = useState<Orientation>("auto");
  const [margin, setMargin] = useState<Margin>("none");
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);
  const addRef = useRef<HTMLInputElement>(null);
  const dragIndex = useRef<number | null>(null);

  async function handleFiles(selected: File[]) {
    setError(null);
    setBusy(true);
    try {
      const uploaded = await uploadMany(selected, "image", (_, sent) => setPercent(sent));
      const added = uploaded.map((image, index) => ({
        ...image,
        previewUrl: URL.createObjectURL(selected[index]),
      }));
      setImages((current) => [...current, ...added]);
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

  function move(from: number, to: number) {
    if (to < 0 || to >= images.length) return;
    setImages((current) => {
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }

  async function convert() {
    setError(null);
    setBusy(true);
    try {
      setResult(
        await runTool("jpg-to-pdf", {
          file_ids: images.map((image) => image.file_id),
          page_size: pageSize,
          orientation,
          margin,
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
    images.forEach((image) => URL.revokeObjectURL(image.previewUrl));
    setImages([]);
    setResult(null);
    setError(null);
  }

  return (
    <ToolShell
      title="JPG to PDF"
      slug="jpg-to-pdf"
      description="Convert images to a PDF. Drag to set the page order."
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
      ) : images.length === 0 ? (
        <UploadZone
          label={busy ? uploadStatus(percent) : "Upload your images"}
          accept={ACCEPT}
          multiple
          disabled={busy}
          onFiles={handleFiles}
        />
      ) : (
        <div>
          <p className="mb-4 text-sm text-muted">
            {images.length} {images.length === 1 ? "image" : "images"} · drag to reorder
          </p>

          <ul className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {images.map((image, index) => (
              <li
                key={image.file_id}
                draggable
                onDragStart={() => (dragIndex.current = index)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => {
                  if (dragIndex.current !== null) move(dragIndex.current, index);
                  dragIndex.current = null;
                }}
                className="glass relative cursor-grab p-2 active:cursor-grabbing"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image.previewUrl}
                  alt={image.filename}
                  className="h-32 w-full rounded object-cover"
                />
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="text-muted">{index + 1}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${image.filename}`}
                    onClick={() =>
                      setImages((current) =>
                        current.filter((item) => item.file_id !== image.file_id),
                      )
                    }
                    className="px-1 text-faint transition-colors hover:text-accent"
                  >
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={() => addRef.current?.click()}
            className="mb-6 text-sm text-accent transition-opacity hover:opacity-75"
          >
            + Add more images
          </button>
          <input
            ref={addRef}
            type="file"
            accept={ACCEPT}
            multiple
            hidden
            onChange={(event) => {
              handleFiles(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
          />

          <Field label="Page size">
            <RadioRow
              name="page_size"
              value={pageSize}
              onChange={setPageSize}
              options={[
                { value: "auto", label: "Auto", hint: "Match each image's own shape." },
                { value: "a4", label: "A4" },
                { value: "letter", label: "Letter" },
              ]}
            />
          </Field>

          <Field label="Orientation">
            <RadioRow
              name="orientation"
              value={orientation}
              onChange={setOrientation}
              options={[
                { value: "auto", label: "Auto" },
                { value: "portrait", label: "Portrait" },
                { value: "landscape", label: "Landscape" },
              ]}
            />
          </Field>

          <Field label="Margin">
            <RadioRow
              name="margin"
              value={margin}
              onChange={setMargin}
              options={[
                { value: "none", label: "None" },
                { value: "small", label: "Small" },
                { value: "large", label: "Large" },
              ]}
            />
          </Field>

          <button
            type="button"
            onClick={convert}
            disabled={busy}
            className="mt-2 w-full rounded-lg bg-accent px-8 py-4 text-lg font-semibold text-white transition-colors hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? "Working…" : "CONVERT TO PDF"}
          </button>
        </div>
      )}
    </ToolShell>
  );
}
