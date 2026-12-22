import { useEffect, useRef, useState } from "react";

import { runTool } from "@/lib/api";
import type { ProcessResult, UploadedFile } from "@/lib/api";
import { LOCAL_FILE_ID, openLocalVideo } from "@/lib/localVideo";
import type { LocalVideo } from "@/lib/localVideo";

type Options = {
  /** Does the page's job on a video opened in this browser. */
  work: (
    video: LocalVideo,
    payload: Record<string, unknown>,
    onProgress: (percent: number) => void,
    signal: AbortSignal,
  ) => Promise<ProcessResult>;
  /** Which files to try here first. The rest are uploaded. */
  wants?: (file: File) => boolean;
};

/**
 * One page's work on a video in this browser, with the server as the fallback.
 * `openLocally` and `onRun` go to `SingleFileTool`.
 */
export function useLocalVideo({ work, wants = () => true }: Options) {
  /** The opened file when it stays in this browser; null when it was uploaded. */
  const [local, setLocal] = useState<LocalVideo | null>(null);
  /** How far the job is, or null when none runs. */
  const [percent, setPercent] = useState<number | null>(null);
  const running = useRef<AbortController | null>(null);
  const resultUrl = useRef<string | null>(null);
  const picked = useRef<string | null>(null);
  /** The file this browser failed on, so that picking it again uploads it. */
  const failed = useRef<string | null>(null);

  function releaseResult() {
    if (resultUrl.current) URL.revokeObjectURL(resultUrl.current);
    resultUrl.current = null;
  }

  useEffect(() => () => local?.close(), [local]);
  useEffect(
    () => () => {
      running.current?.abort();
      releaseResult();
    },
    [],
  );

  async function openLocally(file: File): Promise<UploadedFile | null> {
    releaseResult();
    picked.current = `${file.name}:${file.size}:${file.lastModified}`;
    const here = wants(file) && failed.current !== picked.current;
    const opened = here ? await openLocalVideo(file) : null;
    setLocal(opened);
    return opened?.file ?? null;
  }

  async function onRun(endpoint: string, payload: Record<string, unknown>): Promise<ProcessResult> {
    if (payload.file_id !== LOCAL_FILE_ID || !local) return runTool(endpoint, payload);
    const controller = new AbortController();
    running.current = controller;
    setPercent(0);
    try {
      const result = await work(local, payload, setPercent, controller.signal);
      releaseResult();
      resultUrl.current = result.local_url ?? null;
      return result;
    } catch (workError) {
      if (!controller.signal.aborted) failed.current = picked.current;
      throw workError;
    } finally {
      setPercent(null);
    }
  }

  return { local, percent, openLocally, onRun, cancel: () => running.current?.abort() };
}
