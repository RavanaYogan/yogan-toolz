"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

import SingleFileTool from "@/components/SingleFileTool";
import { INPUT_CLASS, SubmitButton } from "@/components/ui";
import { ApiError, createShare, revokeShare, runTool } from "@/lib/api";
import type { ShareLink, UploadedFile } from "@/lib/api";

function ShareControls({ file }: { file: UploadedFile }) {
  const [link, setLink] = useState<ShareLink | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [revoked, setRevoked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(action: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await action();
    } catch (actionError) {
      setError(actionError instanceof ApiError ? actionError.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!link) return;
    await navigator.clipboard.writeText(link.url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  if (revoked) {
    return <p className="mb-4 text-sm text-muted">The link is switched off. Nobody can open it now.</p>;
  }

  return (
    <>
      {error && <p className="mb-4 text-sm text-red-700 dark:text-red-300">{error}</p>}
      {link ? (
        <>
          <p className="mb-2 text-sm font-medium">Your link</p>
          <div className="mb-3 flex gap-2">
            <input readOnly value={link.url} aria-label="Share link" className={INPUT_CLASS} onFocus={(event) => event.target.select()} />
            <button
              type="button"
              onClick={() => void copy()}
              className="btn-ghost flex shrink-0 items-center gap-1.5 px-4 text-sm"
            >
              {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="mb-6 text-sm text-muted">
            Anyone with this link can open the PDF until{" "}
            {new Date(link.expires_at * 1000).toLocaleString(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
            . Then it is deleted.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void act(async () => {
                await revokeShare(link.share_id);
                setRevoked(true);
              })
            }
            className="btn-ghost px-4 py-2 text-sm text-red-700 dark:text-red-300"
          >
            Switch the link off now
          </button>
        </>
      ) : (
        <>
          <p className="mb-6 text-sm text-muted">
            The link works for 24 hours for anyone who has it, without an account.
            Only share it with people you trust to see this document.
          </p>
          <SubmitButton
            label="Create link"
            busy={busy}
            onClick={() =>
              void act(async () => {
                setLink(await createShare(file.file_id));
              })
            }
          />
        </>
      )}
    </>
  );
}

export default function SharePdfPage() {
  return (
    <SingleFileTool
      title="Share PDF"
      slug="share-pdf"
      description="Get a link to your PDF that anyone can open for 24 hours, then it is deleted."
      uploadHint="One PDF up to 25 MB."
      endpoint="share"
      onRun={runTool}
      controls={({ file }) => <ShareControls file={file} />}
    />
  );
}
