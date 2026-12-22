"use client";

import { useEffect, useRef, useState } from "react";

import { UploadDoodle } from "@/components/Doodles";
import UploadStatus from "@/components/UploadStatus";
import type { Upload } from "@/lib/useUpload";

type Props = {
  label: string;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  /** What the caller takes, spelled out under the button. */
  hint?: string;
  /** Pick or drop whole folders. Every file inside comes through, however deep. */
  directory?: boolean;
  /** The page's upload. While it runs, its progress takes the place of the button. */
  upload?: Upload;
  /** `paths` holds each file's path inside the picked folder, or its bare name. */
  onFiles: (files: File[], paths: string[]) => void;
};

/** Walks a dropped folder. The browser hands over entries, not files. */
async function readEntry(entry: FileSystemEntry): Promise<{ file: File; path: string }[]> {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) =>
      (entry as FileSystemFileEntry).file(resolve, reject),
    );
    return [{ file, path: entry.fullPath.replace(/^\//, "") }];
  }

  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const children: FileSystemEntry[] = [];
  // readEntries returns at most 100 at a time; an empty batch means done.
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
      reader.readEntries(resolve, reject),
    );
    if (batch.length === 0) break;
    children.push(...batch);
  }
  return (await Promise.all(children.map(readEntry))).flat();
}

let claimedPaste: ClipboardEvent | null = null;

/** True when the file fits an `accept` string like ".pdf,image/*". */
function matchesAccept(file: File, accept: string): boolean {
  const tokens = accept.split(",").map((token) => token.trim().toLowerCase()).filter(Boolean);
  if (tokens.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return tokens.some((token) => {
    if (token.startsWith(".")) return name.endsWith(token);
    if (token.endsWith("/*")) return type.startsWith(token.slice(0, -1));
    return type === token;
  });
}

/** Typing in a field must keep its normal paste. */
function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

export default function UploadZone({
  label,
  accept = "application/pdf",
  multiple = false,
  disabled: disabledByPage = false,
  hint,
  directory = false,
  upload,
  onFiles,
}: Props) {
  const uploading = Boolean(upload?.progress);
  const disabled = disabledByPage || uploading;
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function handleFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    const files = Array.from(list);
    onFiles(
      files,
      files.map((file) => file.webkitRelativePath || file.name),
    );
  }

  async function handleDroppedFolders(entries: FileSystemEntry[]) {
    const found = (await Promise.all(entries.map(readEntry))).flat();
    onFiles(
      found.map((item) => item.file),
      found.map((item) => item.path),
    );
  }

  useEffect(() => {
    async function takePaste(copied: File[], entries: FileSystemEntry[]) {
      if (directory) {
        const found = (await Promise.all(entries.map(readEntry))).flat();
        if (found.length > 0) {
          onFiles(
            found.map((item) => item.file),
            found.map((item) => item.path),
          );
          return;
        }
      }
      const pasted = copied.filter(
        (file) => directory || matchesAccept(file, accept),
      );
      if (pasted.length === 0) return;
      const files = multiple ? pasted : pasted.slice(0, 1);
      onFiles(files, files.map((file) => file.name));
    }

    function onPaste(event: ClipboardEvent) {
      const { clipboardData } = event;
      if (disabled || claimedPaste === event || isEditable(event.target)) return;
      if (!clipboardData || !Array.from(clipboardData.items).some((item) => item.kind === "file")) return;
      // Several zones can be mounted; the first one to take the paste claims it.
      claimedPaste = event;
      event.preventDefault();
      // Entries die once the handler returns, so they are taken synchronously here.
      const entries = Array.from(clipboardData.items)
        .map((item) => item.webkitGetAsEntry?.() ?? null)
        .filter((entry): entry is FileSystemEntry => entry !== null);
      void takePaste(Array.from(clipboardData.files), entries);
    }

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [accept, directory, disabled, multiple, onFiles]);

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (disabled) return;
        if (directory) {
          // Entries must be taken now: the list is emptied once the handler returns.
          const entries = Array.from(event.dataTransfer.items)
            .map((item) => item.webkitGetAsEntry())
            .filter((entry): entry is FileSystemEntry => entry !== null);
          handleDroppedFolders(entries);
        } else {
          handleFiles(event.dataTransfer.files);
        }
      }}
      className={`glass relative overflow-hidden p-12 text-center transition-colors ${
        dragging ? "bg-ink/[0.06]" : ""
      } ${disabledByPage ? "opacity-60" : ""}`}
    >
      {/* Only drawn while a file is over the pane: the target is unmistakable. */}
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-3 rounded-[18px] border-2 border-dashed transition-all duration-300 ${
          dragging ? "border-accent/70 opacity-100" : "border-ink/20 opacity-60"
        }`}
      />

      <div className="mb-6 flex justify-center">
        <span className="tile h-16 w-16">
          <UploadDoodle size={48} aria-hidden />
        </span>
      </div>

      {!uploading && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          className="btn-liquid px-8 py-4 text-lg font-semibold"
        >
          {label}
        </button>
      )}
      {upload && <UploadStatus upload={upload} />}

      {!uploading && (
        <p className="mt-4 text-sm text-muted">
          or drop or paste (Ctrl+V) {directory ? "a folder" : multiple ? "files" : "a file"} here
        </p>
      )}
      {hint && <p className="mt-1 text-xs text-faint">{hint}</p>}

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        // Not in React's typings, but browsers all honour it.
        {...(directory ? { webkitdirectory: "" } : {})}
        hidden
        onChange={(event) => {
          handleFiles(event.target.files);
          event.target.value = "";
        }}
      />
    </div>
  );
}
