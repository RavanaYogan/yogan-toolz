"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, ClipboardPaste, CloudDownload, X } from "lucide-react";
import { preconnect } from "react-dom";

import ToolShell from "@/components/ToolShell";
import { SubmitButton, TextInput } from "@/components/ui";
import {
  API_BASE,
  ApiError,
  downloadUrl,
  socialVideoDownload,
  socialVideoInfo,
} from "@/lib/api";
import type { InstagramPostInfo, SocialVideoInfo } from "@/lib/api";
import { canDownloadInPieces, downloadDirect, downloadInPieces, saveFile } from "@/lib/fastDownload";
import { zipFiles } from "@/lib/zip";

type Info = SocialVideoInfo | InstagramPostInfo;

type Props = {
  slug: "pinterest-download" | "instagram-reels-download" | "instagram-post-download";
  title: string;
  description: string;
  platform: string;
  placeholder: string;
};

/** More new characters at once than anyone types: the link was pasted. */
const PASTED_CHARACTERS = 8;
/** Counted as phones do in their file lists, so the size here matches the saved file. */
const MEGABYTE = 1_000_000;

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes} min ${seconds % 60} s` : `${seconds} s`;
}

function formatSize(bytes: number): string {
  return bytes < MEGABYTE ? `${Math.ceil(bytes / 1000)} KB` : `${(bytes / MEGABYTE).toFixed(1)} MB`;
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/** The grey line under the title: who posted it and what is in it. */
function summary(info: Info): string {
  if ("items" in info) {
    const videos = info.items.filter((item) => item.kind === "video").length;
    const photos = info.items.length - videos;
    return [
      info.uploader,
      photos ? plural(photos, "photo") : "",
      videos ? plural(videos, "video") : "",
      info.items.length > 1 ? "saved as a ZIP" : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  return [info.uploader, info.kind].filter(Boolean).join(" · ");
}

/** `seconds` is null when the browser downloads the file by itself, so its end is unknown. */
type Saved = { url: string; filename: string; seconds: number | null; isBackup: boolean };

/** Paste a Pinterest or Instagram link, see the post, save what is in it. */
export default function SocialDownload({ slug, title, description, platform, placeholder }: Props) {
  const [url, setUrl] = useState("");
  const [info, setInfo] = useState<Info | null>(null);
  const [opening, setOpening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ percent: number; secondsLeft: number | null } | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Aborted when the link changes, so an answer for an older link is dropped. */
  const current = useRef<AbortController | null>(null);
  const isPost = slug === "instagram-post-download";
  const isPhoto = info !== null && !("items" in info) && info.kind === "image";

  // Opening a connection takes over a second on the hosted site, so it starts before the paste.
  preconnect(API_BASE, { crossOrigin: "anonymous" });

  useEffect(() => () => current.current?.abort(), []);
  useEffect(
    () => () => {
      if (saved) URL.revokeObjectURL(saved.url);
    },
    [saved],
  );

  function change(next: string) {
    current.current?.abort();
    setUrl(next);
    setInfo(null);
    setOpening(false);
    setBusy(false);
    setProgress(null);
    setSaved(null);
    setError(null);
  }

  async function open(link: string) {
    change(link);
    const controller = new AbortController();
    const { signal } = controller;
    current.current = controller;
    setOpening(true);
    try {
      const found = await socialVideoInfo<Info>(slug, link.trim());
      if (signal.aborted) return;
      setInfo(found);
    } catch (openError) {
      if (signal.aborted) return;
      setError(
        openError instanceof ApiError
          ? openError.message
          : "Could not read that link. Please try again.",
      );
    }
    setOpening(false);
  }

  // Phone keyboards insert the clipboard without a paste event, so the length tells.
  function type(next: string) {
    const pasted = next.length - url.length > PASTED_CHARACTERS && next.includes("/");
    if (pasted) void open(next);
    else change(next);
  }

  async function paste() {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) await open(text);
      else setError("Nothing is copied yet. Copy the link first.");
    } catch {
      setError("The browser did not allow that. Press and hold the box, then choose Paste.");
    }
  }

  /** The post as one file, straight from Instagram's servers. Null when that does not work. */
  async function fetchDirect(
    post: Info,
    onProgress: (percent: number) => void,
    signal: AbortSignal,
  ): Promise<Blob | null> {
    if (!post.direct_urls?.length) return null;
    try {
      const files = await downloadDirect(post.direct_urls, onProgress, signal);
      if (files.length === 1) return files[0];
      return await zipFiles(
        files.map((blob, index) => ({
          name: `${String(index + 1).padStart(2, "0")}.${blob.type.startsWith("video/") ? "mp4" : "jpg"}`,
          blob,
        })),
      );
    } catch {
      return null;
    }
  }

  /** The post made by the API: the file, or its address when the browser must download it by itself. */
  async function fetchFromApi(
    onProgress: (percent: number) => void,
    signal: AbortSignal,
  ): Promise<{ file: Blob | string; filename: string } | null> {
    const made = await socialVideoDownload(slug, url.trim());
    if (signal.aborted) return null;
    // The API may pick another version than the one the preview measured.
    setInfo((shown) => shown && { ...shown, size_bytes: made.size_bytes ?? shown.size_bytes });
    const address = downloadUrl(made.result_id, made.download_token);
    if (canDownloadInPieces) {
      try {
        const file = await downloadInPieces(address, made.size_bytes, onProgress, signal);
        return { file, filename: made.filename };
      } catch {
        if (signal.aborted) return null;
      }
    }
    return { file: address, filename: made.filename };
  }

  async function download() {
    const signal = current.current?.signal;
    if (!info || !signal) return;
    if (saved) {
      saveFile(saved.url, saved.filename);
      return;
    }
    setError(null);
    setBusy(true);
    const started = Date.now();
    let transferStarted = 0;
    const onProgress = (percent: number) => {
      if (signal.aborted) return;
      transferStarted ||= Date.now();
      const elapsed = (Date.now() - transferStarted) / 1000;
      const secondsLeft = percent > 4 && elapsed > 1 ? Math.ceil((elapsed / percent) * (100 - percent)) : null;
      setProgress({ percent, secondsLeft });
    };
    try {
      const direct = await fetchDirect(info, onProgress, signal);
      if (signal.aborted) return;
      setProgress(null);
      transferStarted = 0;
      const ready = direct
        ? { file: direct, filename: info.filename ?? "download" }
        : await fetchFromApi(onProgress, signal);
      if (signal.aborted) return;
      if (ready) {
        const { file, filename } = ready;
        const isBackup = !direct && Boolean(info.direct_urls?.length);
        const finished =
          typeof file === "string"
            ? { url: file, filename, seconds: null, isBackup }
            : {
                url: URL.createObjectURL(file),
                filename,
                seconds: Math.max(Math.round((Date.now() - started) / 1000), 1),
                isBackup,
              };
        setSaved(finished);
        saveFile(finished.url, finished.filename);
      }
    } catch (downloadError) {
      if (signal.aborted) return;
      setError(
        downloadError instanceof ApiError
          ? downloadError.message
          : "The download failed. Please try again.",
      );
    }
    setProgress(null);
    setBusy(false);
  }

  const facts = info
    ? [
        { label: "Size", value: info.size_bytes ? formatSize(info.size_bytes) : "" },
        { label: "Video length", value: info.duration ? formatDuration(info.duration) : "" },
      ].filter((fact) => fact.value)
    : [];

  return (
    <ToolShell title={title} slug={slug} description={description}>
      {error && (
        <p
          role="alert"
          className="mb-6 rounded-2xl bg-red-500/12 px-4 py-3.5 text-sm text-red-700 dark:text-red-200 shadow-[inset_0_0_0_1px_rgb(248_113_113/0.35)]"
        >
          {error}
        </p>
      )}

      <div className="rise">
        <form
          className="mb-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (url.trim()) void open(url);
          }}
        >
          <p className="mb-2 text-sm font-medium">{platform} link</p>
          <div className="flex gap-2">
            <div className="flex-1">
              <TextInput
                type="url"
                ariaLabel={`${platform} link`}
                value={url}
                placeholder={placeholder}
                onChange={type}
              />
            </div>
            <LinkButton
              state={!url ? "paste" : opening || info ? "clear" : "open"}
              onPaste={paste}
              onClear={() => change("")}
            />
          </div>
          <p className="mt-2 text-xs text-faint">
            Public {platform} posts only. This tool does not fetch arbitrary URLs.
            Save your own posts or ones you have permission to keep.
          </p>
        </form>

        {opening && (
          <div role="status" className="glass mb-6 overflow-hidden">
            <div className="h-64 animate-pulse bg-ink/[0.07]" />
            <p className="p-4 text-sm text-muted">
              {isPost ? "Getting the post…" : "Getting the video…"}
            </p>
          </div>
        )}

        {info && (
          <div className="rise">
            <div className="glass mb-4 overflow-hidden">
              {info.thumbnail && (
                /* eslint-disable-next-line @next/next/no-img-element -- a post's
                   preview, not a build-time asset. */
                <img
                  src={info.thumbnail}
                  alt={`Preview of ${info.title}`}
                  referrerPolicy="no-referrer"
                  // Some privacy blockers stop images from Instagram's servers.
                  onError={(event) => {
                    event.currentTarget.hidden = true;
                  }}
                  className="max-h-72 w-full object-contain bg-ink/[0.04] sm:max-h-[420px]"
                />
              )}
              <div className="p-4">
                <p className="font-medium leading-snug line-clamp-2">{info.title}</p>
                <p className="mt-1 text-sm text-muted">{summary(info)}</p>
              </div>
            </div>

            {facts.length > 0 && (
              <dl className="mb-4 flex gap-3 text-center">
                {facts.map(({ label, value }) => (
                  <div key={label} className="glass flex-1 px-4 py-3">
                    <dt className="text-xs text-faint">{label}</dt>
                    <dd className="mt-0.5 font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
            )}

            <SubmitButton
              label={
                saved
                  ? "SAVE AGAIN"
                  : isPost
                    ? "DOWNLOAD POST"
                    : isPhoto
                      ? "DOWNLOAD PHOTO"
                      : "DOWNLOAD VIDEO"
              }
              busy={busy}
              busyLabel={
                progress
                  ? `Downloading ${progress.percent}%${progress.secondsLeft === null ? "" : ` · ${progress.secondsLeft} s left`}`
                  : "Preparing…"
              }
              onClick={download}
            />
            {saved && (
              <p role="status" className="mt-3 text-center text-sm text-muted">
                {saved.seconds === null
                  ? "Your browser is downloading it now."
                  : `Saved to your downloads in ${saved.seconds} s.`}
                {saved.isBackup && " Instagram did not answer this device directly, so it came through our slower server."}
              </p>
            )}
          </div>
        )}

        {!info && !opening && (
          <div className="glass flex flex-col items-center gap-3 p-10 text-center">
            <span className="tile h-14 w-14">
              <CloudDownload size={26} strokeWidth={1.9} aria-hidden />
            </span>
            <p className="text-sm text-muted">Paste a link and the post shows up here.</p>
          </div>
        )}
      </div>
    </ToolShell>
  );
}

const LINK_BUTTONS = {
  paste: { label: "Paste", Icon: ClipboardPaste },
  clear: { label: "Clear", Icon: X },
  open: { label: "Open", Icon: ArrowRight },
};

/** The one button beside the link box: what it does depends on what the box holds. */
function LinkButton({
  state,
  onPaste,
  onClear,
}: {
  state: keyof typeof LINK_BUTTONS;
  onPaste: () => void;
  onClear: () => void;
}) {
  const { label, Icon } = LINK_BUTTONS[state];
  return (
    <button
      key={state}
      type={state === "open" ? "submit" : "button"}
      onClick={state === "paste" ? onPaste : state === "clear" ? onClear : undefined}
      className="btn-liquid flex shrink-0 items-center gap-2 px-5 py-3 text-sm font-semibold"
    >
      <Icon size={15} aria-hidden />
      {label}
    </button>
  );
}
