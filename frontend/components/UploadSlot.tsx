"use client";

import { useRef } from "react";
import { ArrowDown, ArrowUp, X } from "lucide-react";

import { formatSeconds } from "@/components/SingleFileTool";
import UploadStatus from "@/components/UploadStatus";
import UploadZone from "@/components/UploadZone";
import type { UploadKind, UploadedFile } from "@/lib/api";
import { useUpload } from "@/lib/useUpload";

function describe(file: UploadedFile): string {
  const seconds = Number(file.details?.duration_seconds ?? 0);
  const parts = [
    seconds ? formatSeconds(seconds) : null,
    file.details?.resolution ?? null,
    file.details?.format ?? file.details?.image_format ?? null,
  ].filter(Boolean);
  return parts.join(" · ") || "Ready";
}

/**
 * One labelled input of a tool that takes several kinds of file: uploads on
 * drop, then lists what it holds. With `multiple`, items can be reordered.
 */
export default function UploadSlot({
  title,
  kind,
  tool,
  accept,
  label,
  hint,
  multiple = false,
  max,
  files,
  onChange,
  onError,
}: {
  title: string;
  kind: UploadKind;
  /** The tool's slug, for videos: they may be larger than other uploads. */
  tool?: string;
  accept: string;
  label: string;
  hint?: string;
  multiple?: boolean;
  max?: number;
  files: UploadedFile[];
  onChange: (files: UploadedFile[]) => void;
  onError: (message: string | null) => void;
}) {
  const upload = useUpload({
    kind,
    tool,
    onDone: (uploaded) => onChange(multiple ? [...files, ...uploaded] : uploaded),
    onError,
  });
  const addMoreRef = useRef<HTMLInputElement>(null);

  function handleFiles(selected: File[]) {
    const room = max ? Math.max(max - files.length, 0) : selected.length;
    upload.start(selected.slice(0, multiple ? room : 1));
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= files.length) return;
    const next = [...files];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onChange(next);
  }

  return (
    <section className="mb-7">
      <h2 className="mb-2.5 text-sm font-medium">{title}</h2>
      {files.length === 0 ? (
        <UploadZone
          label={label}
          accept={accept}
          hint={hint}
          multiple={multiple}
          upload={upload}
          onFiles={handleFiles}
        />
      ) : (
        <>
          <ul className="space-y-2">
            {files.map((file, index) => (
              <li key={file.file_id} className="glass rise flex items-center gap-3 p-3.5">
                {multiple && <span className="w-5 text-sm text-faint">{index + 1}</span>}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{file.filename}</p>
                  <p className="text-sm text-muted">{describe(file)}</p>
                </div>
                {multiple && (
                  <>
                    <button
                      type="button"
                      aria-label={`Move ${file.filename} up`}
                      disabled={index === 0}
                      onClick={() => move(index, index - 1)}
                      className="btn-ghost flex h-8 w-8 items-center justify-center disabled:opacity-25"
                    >
                      <ArrowUp size={14} aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${file.filename} down`}
                      disabled={index === files.length - 1}
                      onClick={() => move(index, index + 1)}
                      className="btn-ghost flex h-8 w-8 items-center justify-center disabled:opacity-25"
                    >
                      <ArrowDown size={14} aria-hidden />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${file.filename}`}
                  onClick={() => onChange(files.filter((item) => item.file_id !== file.file_id))}
                  className="btn-ghost flex h-8 w-8 items-center justify-center text-muted hover:text-foreground"
                >
                  <X size={14} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          {multiple && (!max || files.length < max) && (
            <>
              <button
                type="button"
                disabled={upload.progress !== null}
                onClick={() => addMoreRef.current?.click()}
                className="mt-3 text-sm text-accent transition-opacity hover:opacity-75 disabled:opacity-40"
              >
                + Add more
              </button>
              <UploadStatus upload={upload} />
              <input
                ref={addMoreRef}
                type="file"
                accept={accept}
                multiple
                hidden
                onChange={(event) => {
                  handleFiles(Array.from(event.target.files ?? []));
                  event.target.value = "";
                }}
              />
            </>
          )}
        </>
      )}
    </section>
  );
}
