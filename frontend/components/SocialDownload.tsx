"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, ClipboardPaste, CloudDownload, X } from "lucide-react";
import { preconnect } from "react-dom";

import ToolShell from "@/components/ToolShell";
import { Field, RadioRow, SubmitButton, TextInput } from "@/components/ui";
import {
  API_BASE,
  ApiError,
  downloadUrl,
  socialVideoDownload,
  socialVideoInfo,
} from "@/lib/api";
import type { InstagramPostInfo, SocialVideoInfo, YouTubeInfo, YouTubeQuality } from "@/lib/api";
import { canDownloadInPieces, downloadDirect, downloadInPieces, saveFile } from "@/lib/fastDownload";
import { zipFiles } from "@/lib/zip";

type Info = SocialVideoInfo | InstagramPostInfo | YouTubeInfo;

type Props = {
  slug:
    | "pinterest-download"
    | "instagram-reels-download"
    | "instagram-post-download"
    | "instagram-story-download"
    | "youtube-download"
    | "youtube-mp3";
  title: string;
  description: string;
  platform: string;
  placeholder: string;
};

/** More new characters at once than anyone types: the link was pasted. */
const PASTED_CHARACTERS = 8;
/** Counted as phones do in their file lists, so the size here matches the saved file. */
const MEGABYTE = 1_000_000;
/** Downloading in pieces holds the file in memory; past this the browser saves it straight to disk. */
const PIECES_UP_TO = 500 * MEGABYTE;
/** The MP3 bitrates on offer, and the one picked first: YouTube's own sound is about 130 kbps. */
const MP3_KBPS = [320, 256, 192, 128];
const DEFAULT_KBPS = 192;
/** The video quality picked first: the best up to 4K, since 8K runs to gigabytes. */
const DEFAULT_HEIGHT_UP_TO = 2160;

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

function isYouTube(info: Info): info is YouTubeInfo {
  return "qualities" in info;
}

/** The first choice for a YouTube video: a height, or an MP3 bitrate. */
function firstChoice(info: YouTubeInfo, isMp3: boolean): string {
  if (isMp3) return String(DEFAULT_KBPS);
  const best = info.qualities.find((quality) => quality.height <= DEFAULT_HEIGHT_UP_TO) ?? info.qualities[0];
  return best ? String(best.height) : "";
}

function qualityName(quality: YouTubeQuality): string {
  return [quality.label, quality.fps > 30 ? `${quality.fps} fps` : "", quality.hdr ? "HDR" : ""]
    .filter(Boolean)
    .join(" · ");
}

/** An MP3's size from its length and bitrate. */
function mp3Bytes(seconds: number, kbps: number): number {
  return seconds * kbps * 125;
}

/** The grey line under the title: who posted it and what is in it. */
function summary(info: Info): string {
  if (isYouTube(info)) return info.uploader;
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
  /** A YouTube video's height, or an MP3's bitrate, as the radio buttons hold it. */
  const [choice, setChoice] = useState("");
  /** Aborted when the link changes, so an answer for an older link is dropped. */
  const current = useRef<AbortController | null>(null);
  const isStory = slug === "instagram-story-download";
  /** A Story comes back like a post: a list of items, saved as one file or a ZIP. */
  const isPost = slug === "instagram-post-download" || isStory;
  const isMp3 = slug === "youtube-mp3";
  const fromYouTube = slug === "youtube-download" || isMp3;
  const isPhoto = info !== null && "kind" in info && info.kind === "image";
  const youtube = info !== null && isYouTube(info) ? info : null;
  const quality = youtube?.qualities.find((option) => String(option.height) === choice) ?? null;
  const thing = fromYouTube ? "video" : isStory ? "story" : "post";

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
    setChoice("");
  }

  /** A new quality or bitrate means a new file, so the one saved before is not offered again. */
  function pick(next: string) {
    if (busy) return;
    setChoice(next);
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
      if (isYouTube(found)) setChoice(firstChoice(found, isMp3));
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

  /** The post as one file, without our server in between. Null when that does not work. */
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
    const picked: Record<string, number> = !fromYouTube
      ? {}
      : isMp3
        ? { kbps: Number(choice) }
        : { height: Number(choice) };
    const made = await socialVideoDownload(slug, url.trim(), picked);
    if (signal.aborted) return null;
    // The API may pick another version than the one the preview measured.
    if (!fromYouTube) {
      setInfo((shown) => shown && { ...shown, size_bytes: made.size_bytes ?? shown.size_bytes });
    }
    const address = downloadUrl(made.result_id, made.download_token);
    if (canDownloadInPieces && (made.size_bytes ?? 0) <= PIECES_UP_TO) {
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

  const size = youtube
    ? isMp3
      ? youtube.duration && mp3Bytes(youtube.duration, Number(choice))
      : quality?.estimated_bytes
    : info?.size_bytes;
  const facts = info
    ? [
        { label: isMp3 ? "About" : "Size", value: size ? formatSize(size) : "" },
        { label: isMp3 ? "Length" : "Video length", value: info.duration ? formatDuration(info.duration) : "" },
      ].filter((fact) => fact.value)
    : [];
  const ready = !youtube || Boolean(choice);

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
            {isStory
              ? "Stories and Highlights this server's Instagram account can see. Videos only, photo stories are skipped."
              : `Public ${platform} ${thing}s only.`}{" "}
            This tool does not fetch arbitrary URLs. Save your own {isStory ? "stories" : `${thing}s`} or ones
            you have permission to keep.
          </p>
        </form>

        {opening && (
          <div role="status" className="glass mb-6 overflow-hidden">
            <div className="h-64 animate-pulse bg-ink/[0.07]" />
            <p className="p-4 text-sm text-muted">
              {isPost ? `Getting the ${thing}…` : "Getting the video…"}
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

            {youtube && isMp3 && (
              <Field
                label="MP3 quality"
                hint={`YouTube's own sound is about ${youtube.audio_kbps || 130} kbps, so a higher bitrate makes a bigger file, not a better sound.`}
              >
                <RadioRow
                  name="kbps"
                  value={choice}
                  onChange={pick}
                  options={MP3_KBPS.map((kbps) => ({
                    value: String(kbps),
                    label: `${kbps} kbps${kbps === DEFAULT_KBPS ? " (recommended)" : ""}`,
                    hint: youtube.duration ? `About ${formatSize(mp3Bytes(youtube.duration, kbps))}` : undefined,
                  }))}
                />
              </Field>
            )}
            {youtube && !isMp3 && youtube.qualities.length > 0 && (
              <Field
                label="Quality"
                hint="Up to 1080p the video plays on every device. 1440p and 4K come as VP9, which phones and most players play; HDR looks dull on screens without HDR."
              >
                <RadioRow
                  name="quality"
                  value={choice}
                  onChange={pick}
                  options={youtube.qualities.map((option) => ({
                    value: String(option.height),
                    label: qualityName(option),
                    hint: option.estimated_bytes ? `About ${formatSize(option.estimated_bytes)}` : undefined,
                  }))}
                />
              </Field>
            )}

            <SubmitButton
              label={
                saved
                  ? "SAVE AGAIN"
                  : isMp3
                    ? "DOWNLOAD MP3"
                    : quality
                      ? `DOWNLOAD ${quality.label.toUpperCase()}`
                      : isPost
                        ? `DOWNLOAD ${thing.toUpperCase()}`
                        : isPhoto
                          ? "DOWNLOAD PHOTO"
                          : "DOWNLOAD VIDEO"
              }
              busy={busy}
              disabled={!ready}
              busyLabel={
                progress
                  ? `Downloading ${progress.percent}%${progress.secondsLeft === null ? "" : ` · ${progress.secondsLeft} s left`}`
                  : fromYouTube
                    ? "Getting it from YouTube… big videos take a few minutes"
                    : "Preparing…"
              }
              onClick={download}
            />
            {saved && (
              <p role="status" className="mt-3 text-center text-sm text-muted">
                {saved.seconds === null
                  ? "Your browser is downloading it now."
                  : `Saved to your downloads in ${saved.seconds} s.`}
                {saved.isBackup && " The fast way did not work on this device, so it came through our slower server."}
              </p>
            )}
          </div>
        )}

        {!info && !opening && (
          <div className="glass flex flex-col items-center gap-3 p-10 text-center">
            <span className="tile h-14 w-14">
              <CloudDownload size={26} strokeWidth={1.9} aria-hidden />
            </span>
            <p className="text-sm text-muted">Paste a link and the {thing} shows up here.</p>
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
