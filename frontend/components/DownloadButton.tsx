"use client";

import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";

import { downloadUrl } from "@/lib/api";
import type { ProcessResult } from "@/lib/api";
import { canDownloadInPieces, downloadInPieces } from "@/lib/fastDownload";

function save(url: string, filename?: string) {
  const link = document.createElement("a");
  link.href = url;
  if (filename) link.download = filename;
  link.click();
}

/** Saves a result: a plain link, or in pieces with a percentage where the site is set up for it. */
export default function DownloadButton({ result }: { result: ProcessResult }) {
  const [percent, setPercent] = useState<number | null>(null);
  const running = useRef<AbortController | null>(null);
  const savedUrl = useRef<string | null>(null);
  const url = result.local_url ?? downloadUrl(result.result_id, result.download_token);
  const inPieces = canDownloadInPieces && !result.local_url;

  useEffect(
    () => () => {
      running.current?.abort();
      if (savedUrl.current) URL.revokeObjectURL(savedUrl.current);
    },
    [],
  );

  async function download() {
    if (percent !== null) return;
    if (!savedUrl.current) {
      const controller = new AbortController();
      running.current = controller;
      setPercent(0);
      try {
        const file = await downloadInPieces(url, result.size_bytes, setPercent, controller.signal);
        savedUrl.current = URL.createObjectURL(file);
      } catch {
        if (!controller.signal.aborted) save(url);
        return;
      } finally {
        setPercent(null);
      }
    }
    save(savedUrl.current, result.filename);
  }

  return (
    <a
      href={url}
      download={result.local_url ? result.filename : undefined}
      aria-busy={percent !== null}
      onClick={
        inPieces
          ? (event) => {
              event.preventDefault();
              void download();
            }
          : undefined
      }
      className="btn-liquid flex w-full max-w-xs items-center justify-center gap-2 px-8 py-4 font-semibold"
    >
      <Download size={18} aria-hidden />
      {percent === null ? "Download result" : `Downloading ${percent}%`}
    </a>
  );
}
