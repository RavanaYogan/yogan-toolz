"use client";

import { useState } from "react";
import { CloudDownload, Search } from "lucide-react";

import CompletedState from "@/components/CompletedState";
import ToolShell from "@/components/ToolShell";
import { Field, RadioRow, SubmitButton, TextInput } from "@/components/ui";
import { ApiError, socialVideoDownload, socialVideoInfo } from "@/lib/api";
import type { InstagramPostInfo, ProcessResult, ReelQuality, SocialVideoInfo } from "@/lib/api";

type Info = SocialVideoInfo | InstagramPostInfo;

type Props = {
  slug: "pinterest-download" | "instagram-reels-download" | "instagram-post-download";
  title: string;
  description: string;
  platform: string;
  placeholder: string;
};

const QUALITIES: { value: ReelQuality; label: string; hint: string }[] = [
  { value: "fast", label: "Fast", hint: "About 2.5 MB per 10 seconds. Looks almost the same." },
  { value: "original", label: "Original quality", hint: "The largest copy, so it takes longer to save." },
];

function formatDuration(seconds: number): string {
  if (!seconds) return "";
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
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
  if (info.kind === "image") {
    const size = info.width && info.height ? `${info.width}x${info.height}` : "";
    return [info.uploader, "photo", size].filter(Boolean).join(" · ");
  }
  return [info.uploader, formatDuration(info.duration), info.height ? `${info.height}p` : ""]
    .filter(Boolean)
    .join(" · ");
}

/** Paste a Pinterest or Instagram link, preview the post, save what is in it. */
export default function SocialDownload({ slug, title, description, platform, placeholder }: Props) {
  const [url, setUrl] = useState("");
  const [info, setInfo] = useState<Info | null>(null);
  const [quality, setQuality] = useState<ReelQuality>("fast");
  const isPost = slug === "instagram-post-download";
  const isReel = slug === "instagram-reels-download";
  const isPhoto = info !== null && !("items" in info) && info.kind === "image";
  const [looking, setLooking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  async function fetchInfo() {
    if (!url.trim()) return;
    setError(null);
    setLooking(true);
    setInfo(null);
    try {
      setInfo(await socialVideoInfo<Info>(slug, url.trim()));
    } catch (lookupError) {
      setError(
        lookupError instanceof ApiError
          ? lookupError.message
          : "Could not read that link. Please try again.",
      );
    } finally {
      setLooking(false);
    }
  }

  async function download() {
    if (!info) return;
    setError(null);
    setBusy(true);
    try {
      setResult(await socialVideoDownload(slug, url.trim(), isReel ? quality : undefined));
    } catch (downloadError) {
      setError(
        downloadError instanceof ApiError
          ? downloadError.message
          : "The download failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setUrl("");
    setInfo(null);
    setResult(null);
    setError(null);
  }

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

      {result ? (
        <CompletedState result={result} onReset={reset} previewImage={info?.thumbnail ?? null} />
      ) : (
        <div className="rise">
          <div className="mb-6">
            <p className="mb-2 text-sm font-medium">{platform} link</p>
            <div className="flex gap-2">
              <div className="flex-1">
                <TextInput
                  type="url"
                  ariaLabel={`${platform} link`}
                  value={url}
                  placeholder={placeholder}
                  onChange={setUrl}
                />
              </div>
              <button
                type="button"
                onClick={fetchInfo}
                disabled={looking || busy || !url.trim()}
                className="btn-liquid flex shrink-0 items-center gap-2 px-5 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              >
                {looking ? (
                  <span
                    aria-hidden
                    className="spin-slow h-4 w-4 rounded-full border-2 border-white/35 border-t-white"
                  />
                ) : (
                  <Search size={15} aria-hidden />
                )}
                {looking ? "Looking…" : "Look up"}
              </button>
            </div>
            <p className="mt-2 text-xs text-faint">
              Public {platform} posts only. This tool does not fetch arbitrary URLs.
              Save your own posts or ones you have permission to keep.
            </p>
          </div>

          {info && (
            <div className="rise">
              <div className="glass mb-6 overflow-hidden">
                {info.thumbnail && (
                  /* eslint-disable-next-line @next/next/no-img-element -- an
                     inlined data URI from our own API, not a build-time asset. */
                  <img
                    src={info.thumbnail}
                    alt={`Preview of ${info.title}`}
                    className="max-h-[420px] w-full object-contain bg-ink/[0.04]"
                  />
                )}
                <div className="p-4">
                  <p className="font-medium leading-snug line-clamp-3">{info.title}</p>
                  <p className="mt-1 text-sm text-muted">{summary(info)}</p>
                </div>
              </div>

              {isReel && (
                <Field label="Quality">
                  <RadioRow name="quality" value={quality} options={QUALITIES} onChange={setQuality} />
                </Field>
              )}

              {busy && (
                <p className="mb-4 text-sm text-muted">
                  {isPost
                    ? "Fetching every photo and video in the post."
                    : isPhoto
                      ? "Fetching the full-size photo."
                      : "Fetching the video and its sound and joining them."}
                </p>
              )}

              <SubmitButton
                label={isPost ? "DOWNLOAD POST" : isPhoto ? "DOWNLOAD PHOTO" : "DOWNLOAD VIDEO"}
                busy={busy}
                disabled={false}
                onClick={download}
              />
            </div>
          )}

          {!info && !looking && (
            <div className="glass flex flex-col items-center gap-3 p-10 text-center">
              <span className="tile h-14 w-14">
                <CloudDownload size={26} strokeWidth={1.9} aria-hidden />
              </span>
              <p className="text-sm text-muted">
                Paste a link above to preview it before saving anything.
              </p>
            </div>
          )}
        </div>
      )}
    </ToolShell>
  );
}
