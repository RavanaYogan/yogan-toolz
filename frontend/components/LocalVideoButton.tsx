"use client";

import { SubmitButton } from "@/components/ui";

/** Runs a job that may happen in this browser: shows how far it is, and Cancel. */
export default function LocalVideoButton({
  label,
  busyVerb,
  busy,
  percent,
  note,
  onRun,
  onCancel,
}: {
  label: string;
  /** "Trimming", shown with the percentage. */
  busyVerb: string;
  busy: boolean;
  /** How far a job in this browser is, or null when none runs. */
  percent: number | null;
  /** Where the video is worked on. */
  note?: string;
  onRun: () => void;
  onCancel: () => void;
}) {
  return (
    <>
      <SubmitButton
        label={label}
        busy={busy}
        busyLabel={percent === null ? undefined : `${busyVerb} ${percent}%`}
        onClick={onRun}
      />
      {percent !== null && (
        <button
          type="button"
          onClick={onCancel}
          className="btn-ghost mx-auto mt-3 block px-4 py-1.5 text-sm text-muted hover:text-foreground"
        >
          Cancel
        </button>
      )}
      {note && <p className="mt-3 text-center text-xs text-faint">{note}</p>}
    </>
  );
}
