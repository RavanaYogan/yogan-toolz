"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { Pause, Play } from "lucide-react";

import SingleFileTool, { formatSeconds } from "@/components/SingleFileTool";
import { Field, INPUT_CLASS, SubmitButton } from "@/components/ui";
import { VIDEO_ACCEPT, runTool, videoFrames } from "@/lib/api";
import type { ProcessResult, UploadedFile } from "@/lib/api";
import { LOCAL_FILE_ID, openLocalVideo } from "@/lib/localTrim";
import type { LocalVideo } from "@/lib/localTrim";
import { MAX_UPLOAD_MB } from "@/lib/site";

const FILMSTRIP_FRAMES = 10;
const MIN_CLIP_SECONDS = 0.1;
/** How long a handle must rest before its frame is read. */
const FRAME_FETCH_DELAY_MS = 180;

type Handle = "start" | "end";

function round(seconds: number): number {
  return Math.round(seconds * 100) / 100;
}

function Controls({
  file,
  busy,
  run,
  videoUrl,
  local,
  trimPercent,
  onCancel,
}: {
  file: UploadedFile;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
  /** The upload as the browser holds it, for live scrubbing when it can decode the format. */
  videoUrl: string | null;
  /** The opened file when it stays in this browser; null when it was uploaded. */
  local: LocalVideo | null;
  /** How far a trim in this browser is, or null when none runs. */
  trimPercent: number | null;
  onCancel: () => void;
}) {
  const reportedSeconds = Number(file.details?.duration_seconds ?? 0);
  const fps = Number(file.details?.fps ?? 0) || 30;
  const frameStep = round(1 / fps) || 0.04;

  const readFrames = useCallback(
    (times: number[], width: number) =>
      local ? local.frames(times, width) : videoFrames(file.file_id, times, width),
    [local, file.file_id],
  );

  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const dragging = useRef<Handle | null>(null);

  /** Whether this browser can decode the file itself; null until it has tried. */
  const [playable, setPlayable] = useState<boolean | null>(null);
  const [playerSeconds, setPlayerSeconds] = useState(0);
  const sourceSeconds = reportedSeconds || playerSeconds || 60;

  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(round(sourceSeconds));
  const [active, setActive] = useState<Handle>("start");
  const [playing, setPlaying] = useState(false);
  const [playhead, setPlayhead] = useState<number | null>(null);

  const [filmstrip, setFilmstrip] = useState<(string | null)[] | null>(null);
  const [serverFrame, setServerFrame] = useState<{ at: number; url: string | null } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const times = Array.from(
      { length: FILMSTRIP_FRAMES },
      (_, index) => ((index + 0.5) * sourceSeconds) / FILMSTRIP_FRAMES,
    );
    readFrames(times, 160)
      .then((frames) => {
        if (!cancelled) setFilmstrip(frames);
      })
      .catch(() => {
        if (!cancelled) setFilmstrip([]);
      });
    return () => {
      cancelled = true;
    };
  }, [readFrames, sourceSeconds]);

  const previewSeconds = active === "start" ? start : Math.max(end - frameStep, start);

  // A browser that cannot decode this format still gets a preview, one frame at a time.
  useEffect(() => {
    if (playable !== false) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      readFrames([previewSeconds], 640)
        .then(([url]) => {
          if (!cancelled) setServerFrame({ at: previewSeconds, url });
        })
        .catch(() => {
          if (!cancelled) setServerFrame({ at: previewSeconds, url: null });
        });
    }, FRAME_FETCH_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [playable, previewSeconds, readFrames]);

  // The player shows the frame under the handle being moved.
  useEffect(() => {
    const video = videoRef.current;
    if (!playable || !video || playing) return;
    video.currentTime = previewSeconds;
  }, [playable, previewSeconds, playing]);

  function setHandle(handle: Handle, seconds: number) {
    setActive(handle);
    if (handle === "start") {
      setStart(round(Math.min(Math.max(seconds, 0), end - MIN_CLIP_SECONDS)));
    } else {
      setEnd(round(Math.max(Math.min(seconds, sourceSeconds), start + MIN_CLIP_SECONDS)));
    }
  }

  function secondsAt(clientX: number): number {
    const box = trackRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) return 0;
    return ((clientX - box.left) / box.width) * sourceSeconds;
  }

  function onTrackPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (busy) return;
    stopPlayback();
    const at = secondsAt(event.clientX);
    const handle: Handle = Math.abs(at - start) <= Math.abs(at - end) ? "start" : "end";
    dragging.current = handle;
    event.currentTarget.setPointerCapture(event.pointerId);
    setHandle(handle, at);
  }

  function onTrackPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (dragging.current) setHandle(dragging.current, secondsAt(event.clientX));
  }

  function onHandleKey(handle: Handle, event: KeyboardEvent<HTMLDivElement>) {
    const current = handle === "start" ? start : end;
    const step = event.shiftKey ? 1 : frameStep;
    const moves: Record<string, number> = {
      ArrowLeft: current - step,
      ArrowDown: current - step,
      ArrowRight: current + step,
      ArrowUp: current + step,
      Home: 0,
      End: sourceSeconds,
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    stopPlayback();
    setHandle(handle, moves[event.key]);
  }

  function stopPlayback() {
    videoRef.current?.pause();
    setPlaying(false);
    setPlayhead(null);
  }

  function togglePlayback() {
    const video = videoRef.current;
    if (!video) return;
    if (playing) {
      stopPlayback();
      return;
    }
    video.currentTime = start;
    setPlaying(true);
    video.play().catch(() => setPlaying(false));
  }

  function onTimeUpdate() {
    const video = videoRef.current;
    if (!video || !playing) return;
    setPlayhead(video.currentTime);
    if (video.currentTime >= end) {
      stopPlayback();
    }
  }

  const percent = (seconds: number) => `${(seconds / sourceSeconds) * 100}%`;
  const clip = round(end - start);
  const serverPreviewLoading = playable === false && serverFrame?.at !== previewSeconds;

  return (
    <>
      <Field
        label="Preview"
        hint={`Showing the ${active === "start" ? "first" : "last"} frame of your clip at ${formatSeconds(previewSeconds)}.`}
      >
        <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-2xl bg-black">
          {videoUrl && playable !== false && (
            <video
              ref={videoRef}
              src={videoUrl}
              playsInline
              preload="auto"
              onLoadedMetadata={(event) => {
                const video = event.currentTarget;
                // Audio-only decode (an unsupported video codec) reports no picture size.
                setPlayable(video.videoWidth > 0);
                if (Number.isFinite(video.duration)) setPlayerSeconds(video.duration);
              }}
              onError={() => setPlayable(false)}
              onTimeUpdate={onTimeUpdate}
              onEnded={stopPlayback}
              className={`h-full w-full object-contain ${playable ? "" : "invisible"}`}
            />
          )}
          {playable === false && serverFrame?.url && (
            // A data URL from the API; next/image adds nothing for it.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={serverFrame.url}
              alt={`Frame at ${formatSeconds(serverFrame.at)}`}
              className="h-full w-full object-contain"
            />
          )}
          {(playable === null || serverPreviewLoading) && (
            <span className="absolute inset-0 animate-pulse bg-white/[0.04]" aria-hidden />
          )}
          <span className="absolute left-3 top-3 rounded-md bg-black/60 px-2 py-1 font-mono text-xs text-white tabular-nums">
            {formatSeconds(playhead ?? previewSeconds)}
          </span>
        </div>
        {playable === false && (
          <p className="mt-2 text-xs text-faint">
            This browser cannot play this format, so the preview shows still frames. The
            trim works the same.
          </p>
        )}
      </Field>

      <Field
        label="Trim"
        hint="Drag the handles over the filmstrip. Arrow keys move a handle one frame, Shift+arrow one second."
      >
        <div
          ref={trackRef}
          onPointerDown={onTrackPointerDown}
          onPointerMove={onTrackPointerMove}
          onPointerUp={() => (dragging.current = null)}
          onPointerCancel={() => (dragging.current = null)}
          className="relative h-16 touch-none select-none overflow-hidden rounded-xl bg-ink/[0.06] shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.12)]"
        >
          <div className="absolute inset-0 flex">
            {(filmstrip ?? Array.from({ length: FILMSTRIP_FRAMES }, () => null)).map((frame, index) => (
              <div key={index} className={`h-full flex-1 overflow-hidden ${filmstrip ? "" : "animate-pulse"}`}>
                {frame && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={frame} alt="" draggable={false} className="h-full w-full object-cover" />
                )}
              </div>
            ))}
          </div>

          <div className="absolute inset-y-0 left-0 bg-black/60" style={{ width: percent(start) }} />
          <div className="absolute inset-y-0 right-0 bg-black/60" style={{ left: percent(end) }} />
          <div
            className="absolute inset-y-0 rounded-lg shadow-[inset_0_0_0_2px_var(--accent)]"
            style={{ left: percent(start), width: percent(end - start) }}
          />
          {playhead !== null && (
            <div className="absolute inset-y-0 w-0.5 bg-white" style={{ left: percent(playhead) }} />
          )}

          {(["start", "end"] as const).map((handle) => {
            const at = handle === "start" ? start : end;
            return (
              <div
                key={handle}
                role="slider"
                tabIndex={0}
                aria-label={handle === "start" ? "Clip start" : "Clip end"}
                aria-valuemin={0}
                aria-valuemax={round(sourceSeconds)}
                aria-valuenow={at}
                aria-valuetext={formatSeconds(at)}
                onFocus={() => setActive(handle)}
                onKeyDown={(event) => onHandleKey(handle, event)}
                className={`absolute inset-y-0 z-10 flex w-4 -translate-x-1/2 cursor-ew-resize items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-white ${
                  active === handle ? "bg-accent" : "bg-accent/75"
                }`}
                style={{ left: percent(at) }}
              >
                <span className="h-6 w-0.5 rounded-full bg-white/90" aria-hidden />
              </div>
            );
          })}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-3">
          <label className="text-xs text-muted">
            Start (s)
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={round(end - MIN_CLIP_SECONDS)}
              step={0.01}
              value={start}
              onFocus={() => setActive("start")}
              onChange={(event) => setHandle("start", Number(event.target.value))}
              className={`${INPUT_CLASS} mt-1 font-mono tabular-nums`}
            />
          </label>
          <label className="text-xs text-muted">
            End (s)
            <input
              type="number"
              inputMode="decimal"
              min={round(start + MIN_CLIP_SECONDS)}
              max={round(sourceSeconds)}
              step={0.01}
              value={end}
              onFocus={() => setActive("end")}
              onChange={(event) => setHandle("end", Number(event.target.value))}
              className={`${INPUT_CLASS} mt-1 font-mono tabular-nums`}
            />
          </label>
          <div className="text-xs text-muted">
            Length
            <p className="mt-1 rounded-2xl bg-ink/[0.03] px-4 py-3 font-mono text-sm tabular-nums text-foreground">
              {formatSeconds(clip)}
            </p>
          </div>
        </div>

        {playable && (
          <button
            type="button"
            onClick={togglePlayback}
            className="btn-ghost mt-3 inline-flex items-center gap-2 px-3 py-2 text-sm"
          >
            {playing ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
            {playing ? "Stop" : "Play the clip"}
          </button>
        )}
      </Field>

      <SubmitButton
        label="TRIM VIDEO"
        busy={busy}
        busyLabel={trimPercent === null ? undefined : `Trimming ${trimPercent}%`}
        onClick={() => {
          stopPlayback();
          run({ start, duration: clip });
        }}
      />
      {trimPercent !== null && (
        <button
          type="button"
          onClick={onCancel}
          className="btn-ghost mx-auto mt-3 block px-4 py-1.5 text-sm text-muted hover:text-foreground"
        >
          Cancel
        </button>
      )}
      <p className="mt-3 text-center text-xs text-faint">
        {local
          ? "Trimmed on your device. This video is not uploaded."
          : "This video was uploaded, because your browser cannot trim it itself."}
      </p>
    </>
  );
}

export default function TrimVideoPage() {
  const [local, setLocal] = useState<LocalVideo | null>(null);
  const [trimPercent, setTrimPercent] = useState<number | null>(null);
  const trimming = useRef<AbortController | null>(null);
  const resultUrl = useRef<string | null>(null);
  const picked = useRef<string | null>(null);
  /** The file this browser failed to trim, so that picking it again uploads it. */
  const failed = useRef<string | null>(null);

  function releaseResult() {
    if (resultUrl.current) URL.revokeObjectURL(resultUrl.current);
    resultUrl.current = null;
  }

  useEffect(() => () => local?.close(), [local]);
  useEffect(
    () => () => {
      trimming.current?.abort();
      releaseResult();
    },
    [],
  );

  async function openLocally(file: File): Promise<UploadedFile | null> {
    releaseResult();
    picked.current = `${file.name}:${file.size}:${file.lastModified}`;
    const opened = failed.current === picked.current ? null : await openLocalVideo(file);
    setLocal(opened);
    return opened?.file ?? null;
  }

  async function trim(endpoint: string, payload: Record<string, unknown>): Promise<ProcessResult> {
    if (payload.file_id !== LOCAL_FILE_ID || !local) return runTool(endpoint, payload);
    const controller = new AbortController();
    trimming.current = controller;
    setTrimPercent(0);
    try {
      const result = await local.trim(
        Number(payload.start),
        Number(payload.duration),
        setTrimPercent,
        controller.signal,
      );
      releaseResult();
      resultUrl.current = result.local_url ?? null;
      return result;
    } catch (trimError) {
      if (!controller.signal.aborted) failed.current = picked.current;
      throw trimError;
    } finally {
      setTrimPercent(null);
    }
  }

  return (
    <SingleFileTool
      title="Trim video"
      slug="trim-video"
      description="Cut a clip down to the part you want, frame-accurate, with a live preview."
      endpoint="trim-video"
      kind="video"
      accept={VIDEO_ACCEPT}
      uploadLabel="Choose your video"
      uploadHint={`Most MP4, MOV, MKV and WEBM videos are trimmed on your device, with no upload. Others are uploaded, up to ${MAX_UPLOAD_MB} MB.`}
      openLocally={openLocally}
      onRun={trim}
      controls={({ file, busy, run, inputUrl }) => (
        <Controls
          key={file.file_id}
          file={file}
          busy={busy}
          run={run}
          videoUrl={inputUrl}
          local={file.file_id === LOCAL_FILE_ID ? local : null}
          trimPercent={trimPercent}
          onCancel={() => trimming.current?.abort()}
        />
      )}
    />
  );
}
