import { RotateCcw } from "lucide-react";

import type { UploadProgress } from "@/lib/api";
import type { Upload } from "@/lib/useUpload";

/** Sending and the server's check are separate steps, so they never share a percentage. */
function describe({ phase, percent, done, total }: UploadProgress): string {
  if (phase === "fetching") return `Uploaded. Preparing on the server ${percent}%`;
  if (phase === "checking") return "Uploaded. Checking on the server…";
  return total > 1 ? `Uploading ${percent}% · ${done} of ${total} files` : `Uploading ${percent}%`;
}

/** The bar and Cancel of a running upload, or Try again after a lost one. */
export default function UploadStatus({
  upload: { progress, cancel, retry },
}: {
  upload: Pick<Upload, "progress" | "cancel" | "retry">;
}) {
  if (!progress) {
    if (!retry) return null;
    return (
      <div className="mt-4">
        <button
          type="button"
          onClick={retry}
          className="btn-ghost inline-flex items-center gap-2 px-4 py-2 text-sm font-medium"
        >
          <RotateCcw size={14} aria-hidden />
          Try again
        </button>
      </div>
    );
  }

  const checking = progress.phase === "checking";
  return (
    <div className="mx-auto mt-4 w-full max-w-sm text-center">
      <p className="text-sm font-medium tabular-nums">{describe(progress)}</p>
      <div
        role="progressbar"
        aria-label={
          checking ? "Checking on the server" : progress.phase === "fetching" ? "Preparing on the server" : "Upload"
        }
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={checking ? undefined : progress.percent}
        className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-ink/10"
      >
        <div
          className={`h-full rounded-full bg-accent transition-[width] duration-200 ${checking ? "animate-pulse" : ""}`}
          style={{ width: `${progress.percent}%` }}
        />
      </div>
      <button
        type="button"
        onClick={cancel}
        className="btn-ghost mt-3 px-4 py-1.5 text-sm text-muted transition-colors hover:text-foreground"
      >
        Cancel
      </button>
    </div>
  );
}
