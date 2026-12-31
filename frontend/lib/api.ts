import { HOSTED, MAX_UPLOAD_MB, MAX_VIDEO_MB } from "@/lib/site";
import { getAccessToken, supabase } from "@/lib/supabase";

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000";

export type UploadKind =
  | "pdf"
  | "image"
  | "video"
  | "audio"
  | "text"
  | "zip"
  | "damaged_pdf"
  | "any";

/** Image pickers name HEIC and HEIF too: desktops often give those files no MIME type. */
export const IMAGE_ACCEPT = "image/*,.heic,.heif";
/**
 * Every video container ffmpeg reads. Extensions as well as video/*, since
 * browsers give some of these (.mkv, .ts, .mts, .vob) no video MIME type.
 */
export const VIDEO_ACCEPT =
  "video/*,.mp4,.m4v,.mov,.mkv,.webm,.avi,.wmv,.asf,.flv,.f4v,.3gp,.3g2,.ts,.mts,.m2ts,.mpg,.mpeg,.vob,.ogv,.mxf,.dv,.rm,.rmvb,.divx";

export type UploadedFile = {
  file_id: string;
  filename: string;
  page_count: number;
  encrypted: boolean;
  kind: string;
  /** Display facts about the upload, e.g. a video's duration and resolution. */
  details?: Record<string, string>;
};

export type ProcessResult = {
  status: string;
  result_id: string;
  filename: string;
  /** Set for single-PDF results. */
  page_count: number | null;
  /** Set for ZIP results. */
  file_count: number | null;
  details: Record<string, string | number>;
  /** Short-lived download permission on the hosted site, where links cannot carry a login header. */
  download_token?: string | null;
  /** Text read from the file as Markdown, for tools that extract it (OCR PDF). */
  text?: string | null;
  /** What the tool could not do although it succeeded, for the user to act on. */
  warnings?: string[];
  /** Size of the result on the server. */
  size_bytes?: number | null;
  /** Object URL of a result made in this browser, which the server knows nothing about. */
  local_url?: string;
};

export class ApiError extends Error {
  /** `retryable`: the same request may well work next time, as after a lost connection. */
  constructor(
    message: string,
    readonly retryable = false,
  ) {
    super(message);
  }
}

/**
 * fetch, but a dead backend reports itself instead of surfacing as a bare
 * TypeError that every caller turns into "something failed".
 *
 * The usual cause is simply that the API is not running, so say that.
 */
async function apiFetch(
  url: string,
  init: RequestInit,
  send: (url: string, init: RequestInit) => Promise<Response> = fetch,
  tokenSeconds = 0,
): Promise<Response> {
  const token = await getAccessToken(tokenSeconds);
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let response: Response;
  try {
    response = await send(url, { ...init, headers });
  } catch (sendError) {
    if (sendError instanceof ApiError || init.signal?.aborted) throw sendError;
    throw new ApiError(
      HOSTED
        ? "Cannot reach the server. Check your internet connection, then try again."
        : `Cannot reach the PDF service at ${API_BASE}. Start the backend, then try again.`,
      true,
    );
  }
  if (response.status === 401) {
    // A rejected token (for example a sign-in whose time ran out) needs a fresh sign-in.
    if (token) await supabase?.auth.signOut();
    throw new ApiError(
      token
        ? await readError(response)
        : "Your session has ended. Sign in again to continue.",
    );
  }
  return response;
}

export type SessionInfo = {
  /** When the signed-in user's access ends, in epoch seconds, or null when it does not. */
  expires_at: number | null;
  /** True when the API counts this user as an admin, so the admin tools work. */
  admin: boolean;
};

export async function getSessionInfo(): Promise<SessionInfo> {
  const response = await apiFetch(`${API_BASE}/api/v1/session`, { method: "GET" });
  if (!response.ok) throw new ApiError(await readError(response));
  const body: Partial<SessionInfo> = await response.json();
  return { expires_at: body.expires_at ?? null, admin: body.admin === true };
}

export type Role = "user" | "admin";

export type Person = {
  email: string;
  role: Role;
  /** Named on the server (YOGAN_ADMIN_EMAILS): shown, but changeable only there. */
  owner: boolean;
};

export type PeopleList = {
  people: Person[];
  /** The signed-in admin's own address, which they cannot change here. */
  you: string | null;
};

async function peopleCall(path: string, method: string, body?: object): Promise<PeopleList> {
  const response = await apiFetch(`${API_BASE}/api/v1/admin/people${path}`, {
    method,
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new ApiError(await readError(response));
  return response.json();
}

/** Admins only: everyone with a role, owners first. */
export function listPeople(): Promise<PeopleList> {
  return peopleCall("", "GET");
}

/** Admins only: add someone, or change their role. */
export function setPersonRole(email: string, role: Role): Promise<PeopleList> {
  return peopleCall("", "PUT", { email, role });
}

/** Admins only. The address goes in the body, never the URL. */
export function removePerson(email: string): Promise<PeopleList> {
  return peopleCall("/remove", "POST", { email });
}

async function readError(response: Response): Promise<string> {
  try {
    const body = await response.json();
    if (typeof body.detail === "string") return body.detail;
    if (Array.isArray(body.detail)) return body.detail[0]?.msg ?? "Invalid request.";
  } catch {
    // Fall through to the generic message.
  }
  return "Something went wrong. Please try again.";
}

const MEGABYTE = 1024 * 1024;

/** Rejects a file the server would refuse, before any of it is sent. */
function checkSize(file: File, kind: UploadKind, tool?: string) {
  // Self-hosted servers take "any" files at every size.
  if (kind === "any" && !HOSTED) return;
  const limit = kind === "video" && tool ? MAX_VIDEO_MB : MAX_UPLOAD_MB;
  if (file.size > limit * MEGABYTE) {
    // Rounded up, so a file one byte over never reads as exactly the limit.
    const size = (Math.ceil((file.size / MEGABYTE) * 10) / 10).toFixed(1);
    const shown = Number(size) > limit ? size : String(limit);
    throw new ApiError(`${file.name} is ${shown} MB. The limit is ${limit} MB per file.`);
  }
}

export type UploadProgress = {
  /**
   * Once every byte is sent only the server is still working: "fetching" a large
   * video from storage, with its own percentage, or "checking" the file.
   */
  phase: "uploading" | "fetching" | "checking";
  percent: number;
  done: number;
  total: number;
};

/** Long enough for a slow upload, for servers that check the login only once the file is in. */
const UPLOAD_TOKEN_SECONDS = 15 * 60;
/** Silence after which an upload counts as lost. The server's own checks get longer. */
const STALLED_MS = 60_000;
const CHECK_TIMEOUT_MS = 180_000;
/** A finished upload is reused by a retry this long, well inside the server's 15 minutes. */
const REUSE_MS = 10 * 60_000;

/**
 * What is known of each picked file, so a retry repeats the same upload: the
 * server keeps one copy per key, and a file already stored is not sent again.
 */
const attempts = new WeakMap<File, { kind: UploadKind; key: string; stored?: UploadedFile; at: number }>();

function attemptFor(file: File, kind: UploadKind) {
  let attempt = attempts.get(file);
  if (!attempt || attempt.kind !== kind) {
    // randomUUID needs a secure page; self-hosting over plain HTTP has only getRandomValues.
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    attempt = { kind, key, at: 0 };
    attempts.set(file, attempt);
  }
  return attempt;
}

/** A request that reports how much of the body has been sent, which fetch cannot do. */
function sendWithProgress(
  url: string,
  init: RequestInit,
  onSent: (bytes: number, all: boolean) => void,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const { signal } = init;
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const request = new XMLHttpRequest();
    let started = false;
    let timer = 0;

    const cancel = () => {
      request.abort();
      finish(() => reject(signal?.reason));
    };
    const lost = () => {
      request.abort();
      finish(() =>
        reject(
          started
            ? new ApiError("The connection was lost during the upload. Check it, then try again.", true)
            : new TypeError("Upload failed"),
        ),
      );
    };
    function finish(settle: () => void) {
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      settle();
    }
    function expectNewsWithin(milliseconds: number) {
      window.clearTimeout(timer);
      timer = window.setTimeout(lost, milliseconds);
    }

    request.open(init.method ?? "POST", url);
    new Headers(init.headers).forEach((value, name) => request.setRequestHeader(name, value));
    request.upload.onprogress = (event) => {
      started = true;
      expectNewsWithin(STALLED_MS);
      onSent(event.loaded, false);
    };
    request.upload.onload = (event) => {
      started = true;
      expectNewsWithin(CHECK_TIMEOUT_MS);
      onSent(event.loaded, true);
    };
    request.onload = () =>
      finish(() => resolve(new Response(request.responseText, { status: request.status })));
    request.onerror = lost;
    signal?.addEventListener("abort", cancel);
    expectNewsWithin(STALLED_MS);
    request.send(init.body as FormData | Blob);
  });
}

/** Abort reason for the Cancel button. Any other abort leaves a large upload resumable. */
export const UPLOAD_CANCELLED = "cancelled";

type LargeUpload = {
  upload_id: string;
  state: "uploading" | "fetching" | "ready" | "failed";
  part_bytes: number;
  part_count: number;
  uploaded_parts: number[];
  percent: number;
  error: string | null;
  retryable: boolean;
  file: UploadedFile | null;
};

const PART_CONCURRENCY = 4;
/** Tries per part, waiting 1, 2, 4 and 8 seconds in between. */
const PART_ATTEMPTS = 5;
/** Links per request, the most the server signs at once. */
const LINK_BATCH = 32;
/** Links work for 15 minutes. Older than this they are signed again. */
const LINK_FRESH_MS = 10 * 60_000;
const FETCH_POLL_MS = 3000;
/** Times the server may report parts missing after all were sent. */
const COMPLETE_ROUNDS = 3;

async function largeUploadRequest<Reply = LargeUpload>(
  path: string,
  init: RequestInit,
  payload?: Record<string, unknown>,
): Promise<Reply> {
  const response = await apiFetch(`${API_BASE}/api/v1/large-uploads${path}`, {
    ...init,
    ...(payload && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  });
  if (!response.ok) {
    throw new ApiError(await readError(response), response.status >= 500 || response.status === 429);
  }
  return response.json();
}

function pause(milliseconds: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = () => {
      window.clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = window.setTimeout(() => {
      signal?.removeEventListener("abort", stop);
      resolve();
    }, milliseconds);
    if (signal?.aborted) stop();
    signal?.addEventListener("abort", stop, { once: true });
  });
}

/** Repeats `work` while it fails in a way that may pass. */
async function persist<Result>(work: () => Promise<Result>, signal?: AbortSignal): Promise<Result> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (workError) {
      const passing = !(workError instanceof ApiError) || workError.retryable;
      if (signal?.aborted || !passing || attempt === PART_ATTEMPTS) throw workError;
    }
    await pause(1000 * 2 ** (attempt - 1), signal);
  }
}

let largeUploadTurn: Promise<void> = Promise.resolve();

/** Large uploads run one after another: each already fills the connection. */
async function inTurn<Result>(work: () => Promise<Result>, signal?: AbortSignal): Promise<Result> {
  const previous = largeUploadTurn;
  let release = () => {};
  const finished = new Promise<void>((resolve) => (release = resolve));
  largeUploadTurn = previous.then(() => finished);
  try {
    await new Promise<void>((resolve, reject) => {
      if (signal?.aborted) reject(signal.reason);
      signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
      previous.then(resolve);
    });
    return await work();
  } finally {
    release();
  }
}

/**
 * Where this browser remembers a file's upload key, so picking the file again
 * after a reload resumes it. A digest, to keep file names off the disk.
 */
async function resumeEntry(file: File): Promise<string | null> {
  // Digests need a secure page. Without one an upload resumes only until a reload.
  if (!crypto.subtle) return null;
  const facts = new TextEncoder().encode(`${file.size}:${file.lastModified}:${file.name}`);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", facts));
  return `large-upload:${Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Sends every part the server does not have yet, a few at a time. */
async function sendParts(
  file: File,
  { upload_id, part_bytes, part_count, uploaded_parts }: LargeUpload,
  onProgress: (progress: UploadProgress) => void,
  signal?: AbortSignal,
) {
  const slice = (part: number) => file.slice((part - 1) * part_bytes, part * part_bytes);
  const sentBytes = new Map(uploaded_parts.map((part) => [part, slice(part).size]));
  const unfinished = Array.from({ length: part_count }, (_, index) => index + 1).filter(
    (part) => !sentBytes.has(part),
  );
  const queue = [...unfinished];

  const group = new AbortController();
  const cancel = () => group.abort(signal?.reason);
  if (signal?.aborted) cancel();
  signal?.addEventListener("abort", cancel);

  function report() {
    const sent = [...sentBytes.values()].reduce((sum, bytes) => sum + bytes, 0);
    const percent = Math.min(Math.floor((sent / file.size) * 100), 99);
    onProgress({ phase: "uploading", percent, done: 0, total: 1 });
  }

  const links = new Map<number, string>();
  let signedAt = 0;
  let signing: Promise<void> | null = null;

  async function signLinks() {
    const { urls } = await largeUploadRequest<{ urls: Record<string, string> }>(
      `/${upload_id}/parts`,
      { method: "POST", signal: group.signal },
      { part_numbers: unfinished.slice(0, LINK_BATCH) },
    );
    Object.entries(urls).forEach(([part, url]) => links.set(Number(part), url));
    signedAt = Date.now();
  }

  async function linkFor(part: number): Promise<string> {
    if (!links.has(part) || Date.now() - signedAt > LINK_FRESH_MS) {
      signing ??= signLinks().finally(() => (signing = null));
      await signing;
    }
    return links.get(part)!;
  }

  async function sendPart(part: number) {
    const body = slice(part);
    try {
      const url = await linkFor(part);
      const response = await sendWithProgress(
        url,
        { method: "PUT", body, signal: group.signal },
        (bytes) => {
          sentBytes.set(part, bytes);
          report();
        },
      );
      if (!response.ok) {
        links.delete(part);
        throw new ApiError("The upload storage refused a part. Try again.", true);
      }
      sentBytes.set(part, body.size);
      unfinished.splice(unfinished.indexOf(part), 1);
    } catch (partError) {
      sentBytes.delete(part);
      if (partError instanceof ApiError) throw partError;
      throw new ApiError("The connection was lost during the upload. Check it, then try again.", true);
    }
  }

  async function worker() {
    for (let part = queue.shift(); part !== undefined; part = queue.shift()) {
      const current = part;
      await persist(() => sendPart(current), group.signal);
    }
  }

  report();
  try {
    await Promise.all(Array.from({ length: PART_CONCURRENCY }, worker));
  } catch (partError) {
    group.abort(partError);
    throw partError;
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
}

/**
 * Uploads a large video straight to storage in parts, then waits for the server
 * to fetch it. Parts that already arrived are never sent again.
 */
async function uploadInParts(
  file: File,
  tool: string,
  attempt: { key: string },
  onProgress: (progress: UploadProgress) => void,
  signal?: AbortSignal,
): Promise<UploadedFile> {
  const entry = await resumeEntry(file);
  const remembered = entry && browserStorage()?.getItem(entry);
  if (remembered) attempt.key = remembered;
  else if (entry) browserStorage()?.setItem(entry, attempt.key);
  const forget = () => {
    if (entry) browserStorage()?.removeItem(entry);
  };

  onProgress({ phase: "uploading", percent: 0, done: 0, total: 1 });
  let upload: LargeUpload | null = null;
  try {
    upload = await largeUploadRequest<LargeUpload>(
      "",
      { method: "POST", signal },
      { filename: file.name, size: file.size, tool, upload_key: attempt.key },
    );
    const path = `/${upload.upload_id}`;
    for (let round = 0; upload.state === "uploading"; round++) {
      if (round === COMPLETE_ROUNDS) {
        throw new ApiError("Some parts of the video did not arrive. Try again.", true);
      }
      await sendParts(file, upload, onProgress, signal);
      upload = await persist<LargeUpload>(
        () => largeUploadRequest(`${path}/complete`, { method: "POST", signal }),
        signal,
      );
    }
    while (upload.state === "fetching") {
      onProgress({ phase: "fetching", percent: upload.percent, done: 0, total: 1 });
      await pause(FETCH_POLL_MS, signal);
      upload = await persist<LargeUpload>(
        () => largeUploadRequest(path, { method: "GET", signal }),
        signal,
      );
    }
    if (!upload.file) {
      throw new ApiError(upload.error ?? "Upload failed. Please try again.", upload.retryable);
    }
    forget();
    return upload.file;
  } catch (uploadError) {
    if (signal?.aborted && signal.reason === UPLOAD_CANCELLED) {
      forget();
      // A fresh key next time, so this cleanup can never hit a new upload.
      attempts.delete(file);
      if (upload) {
        void apiFetch(`${API_BASE}/api/v1/large-uploads/${upload.upload_id}/abort`, {
          method: "POST",
          keepalive: true,
        }).catch(() => {});
      }
    } else if (uploadError instanceof ApiError && !uploadError.retryable) {
      forget();
    }
    throw uploadError;
  }
}

/**
 * Uploads one file. Sending the same File again after a failure never leaves
 * two copies. Aborting `signal` stops it and rejects with an AbortError.
 */
export async function uploadFile(
  file: File,
  kind: UploadKind = "pdf",
  onProgress: (progress: UploadProgress) => void = () => {},
  signal?: AbortSignal,
  /** The tool's slug, for videos: they may be larger than other uploads. */
  tool?: string,
): Promise<UploadedFile> {
  checkSize(file, kind, tool);
  const attempt = attemptFor(file, kind);
  if (attempt.stored && Date.now() - attempt.at < REUSE_MS) return attempt.stored;
  if (tool && kind === "video" && file.size > MAX_UPLOAD_MB * MEGABYTE) {
    attempt.stored = await inTurn(() => uploadInParts(file, tool, attempt, onProgress, signal), signal);
    attempt.at = Date.now();
    return attempt.stored;
  }

  const form = new FormData();
  form.append("file", file);

  onProgress({ phase: "uploading", percent: 0, done: 0, total: 1 });
  const response = await apiFetch(
    `${API_BASE}/api/v1/files/upload?kind=${kind}&upload_key=${attempt.key}`,
    { method: "POST", body: form, signal },
    (url, init) =>
      sendWithProgress(url, init, (bytes, all) =>
        onProgress({
          phase: all ? "checking" : "uploading",
          // The form adds a little to the file's own size.
          percent: all ? 100 : Math.min(Math.floor((bytes / (file.size || 1)) * 100), 99),
          done: 0,
          total: 1,
        }),
      ),
    UPLOAD_TOKEN_SECONDS,
  );
  if (!response.ok) {
    throw new ApiError(await readError(response), response.status >= 500 || response.status === 429);
  }
  attempt.stored = (await response.json()) as UploadedFile;
  attempt.at = Date.now();
  return attempt.stored;
}

function isHeif(file: File): boolean {
  return /\.hei[cf]$/i.test(file.name) || /^image\/hei[cf]/.test(file.type);
}

/**
 * Object URL for showing an uploaded image. HEIC is shown from the server's
 * JPEG copy, since most browsers cannot draw HEIC themselves.
 */
export async function imagePreviewUrl(file: File, uploaded: UploadedFile): Promise<string> {
  if (!isHeif(file)) return URL.createObjectURL(file);
  const response = await apiFetch(`${API_BASE}/api/v1/files/${uploaded.file_id}/content`, {
    method: "GET",
  });
  if (!response.ok) throw new ApiError(await readError(response));
  return URL.createObjectURL(await response.blob());
}

/** Uploads in flight at once. Enough to keep the pipe full without flooding it. */
const UPLOAD_CONCURRENCY = 4;

/**
 * Uploads many files a few at a time and returns them in input order.
 * One failure stops the rest and is rethrown. Calling it again with the same
 * files sends only those that did not finish.
 */
export async function uploadMany(
  files: File[],
  kind: UploadKind,
  onProgress: (progress: UploadProgress) => void,
  signal?: AbortSignal,
  tool?: string,
): Promise<UploadedFile[]> {
  files.forEach((file) => checkSize(file, kind, tool));
  const uploaded: UploadedFile[] = new Array(files.length);
  const progress: UploadProgress[] = files.map(() => ({ phase: "uploading", percent: 0, done: 0, total: 1 }));
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  let next = 0;
  let done = 0;

  const group = new AbortController();
  const cancel = () => group.abort(signal?.reason);
  if (signal?.aborted) cancel();
  signal?.addEventListener("abort", cancel);

  function report() {
    const sent = progress.reduce((sum, { percent }, index) => sum + (files[index].size * percent) / 100, 0);
    const allSent = progress.every(({ phase }) => phase !== "uploading");
    if (allSent && files.length === 1) {
      onProgress({ ...progress[0], done });
      return;
    }
    onProgress({
      phase: allSent ? "checking" : "uploading",
      percent: allSent ? 100 : Math.min(Math.floor((sent / (totalBytes || 1)) * 100), 99),
      done,
      total: files.length,
    });
  }

  async function worker() {
    while (next < files.length) {
      group.signal.throwIfAborted();
      const index = next++;
      const update = (change: UploadProgress) => {
        progress[index] = change;
        report();
      };
      uploaded[index] = await uploadFile(files[index], kind, update, group.signal, tool);
      done += 1;
      update({ phase: "checking", percent: 100, done: 1, total: 1 });
    }
  }

  try {
    await Promise.all(Array.from({ length: Math.min(UPLOAD_CONCURRENCY, files.length) }, worker));
  } catch (uploadError) {
    group.abort(uploadError);
    throw uploadError;
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
  return uploaded;
}

/** POSTs to a tool endpoint and returns its result. */
export async function runTool(
  tool: string,
  payload: Record<string, unknown>,
): Promise<ProcessResult> {
  const response = await apiFetch(`${API_BASE}/api/v1/tools/${tool}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new ApiError(await readError(response));
  return response.json();
}

export function mergePdf(fileIds: string[]): Promise<ProcessResult> {
  return runTool("merge", { file_ids: fileIds });
}

/** Zips uploaded files, each stored at its given path inside the archive. */
export function zipFiles(
  entries: { file_id: string; path: string }[],
  outputFilename: string,
): Promise<ProcessResult> {
  return runTool("folder-to-zip", { entries, output_filename: outputFilename });
}

export function mergeVideos(fileIds: string[]): Promise<ProcessResult> {
  return runTool("merge-video", { file_ids: fileIds });
}

/** JPEG stills of an uploaded video at `times` seconds, as data URLs; null where none could be read. */
export async function videoFrames(
  fileId: string,
  times: number[],
  width = 320,
): Promise<(string | null)[]> {
  const response = await apiFetch(`${API_BASE}/api/v1/tools/video-frames`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ file_id: fileId, times, width }),
  });
  if (!response.ok) throw new ApiError(await readError(response));
  const body: { frames: (string | null)[] } = await response.json();
  return body.frames;
}

type SocialInfo = {
  title: string;
  uploader: string;
  /** Inlined as a data URI, or with `direct_urls` its address on Instagram's servers. */
  thumbnail: string | null;
  /** The finished files on Instagram's servers or the Pinterest relay. Empty when the API has to fetch them. */
  direct_urls?: string[];
  /** What to save it as. */
  filename?: string;
  /** Size of everything in the post, or null when unknown. */
  size_bytes?: number | null;
  /** Seconds, when the post is one video. 0 when it is not, or when unknown. */
  duration?: number;
};

export type SocialVideoInfo = SocialInfo & {
  /** Height of the best rendition on offer, or of the photo. 0 when unknown. */
  height: number;
  /** "image" for a Pinterest photo pin, saved as a JPG. */
  kind: "video" | "image";
  /** Width of the best rendition or of the photo. 0 when unknown. */
  width: number;
};

export type InstagramPostInfo = SocialInfo & {
  items: { kind: "video" | "image"; width: number; height: number }[];
};

export type YouTubeQuality = {
  /** YouTube's name for the quality: 1080 is 1080p, the highest offered. */
  height: number;
  label: string;
  width: number;
  fps: number;
  hdr: boolean;
  /** Picture and sound together, or 0 when YouTube gave no size. */
  estimated_bytes: number;
};

export type YouTubeInfo = SocialInfo & {
  /** The qualities this video really has, highest first. */
  qualities: YouTubeQuality[];
  /** Bitrate of the best sound stream in kbit/s, or 0 when unknown. */
  audio_kbps: number;
};

/** Both YouTube tools read a video through the same lookup. */
const INFO_PATHS: Record<string, string> = {
  "youtube-download": "youtube-info",
  "youtube-mp3": "youtube-info",
};

/** Reads a Pinterest, Instagram, Threads or YouTube post's details; `slug` is the tool's slug. */
export async function socialVideoInfo<Info = SocialVideoInfo>(slug: string, url: string): Promise<Info> {
  const infoPath = INFO_PATHS[slug] ?? slug.replace(/-download$/, "-info");
  const response = await apiFetch(`${API_BASE}/api/v1/tools/${infoPath}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  if (!response.ok) throw new ApiError(await readError(response));
  return response.json();
}

/** `choice` carries what the tool lets you pick: a YouTube video's height, or an MP3's kbps. */
export function socialVideoDownload(
  slug: string,
  url: string,
  choice: Record<string, number> = {},
): Promise<ProcessResult> {
  return runTool(slug, { url, ...choice });
}

export function downloadUrl(resultId: string, downloadToken?: string | null): string {
  const url = `${API_BASE}/api/v1/results/${resultId}/download`;
  return downloadToken ? `${url}?token=${encodeURIComponent(downloadToken)}` : url;
}

/**
 * The same file, flagged as an inline render.
 *
 * The API audits every result that leaves it. Without this flag, showing a
 * preview would be recorded as a download the user never performed.
 */
export function previewUrl(resultId: string, downloadToken?: string | null): string {
  const url = downloadUrl(resultId, downloadToken);
  return `${url}${url.includes("?") ? "&" : "?"}preview=true`;
}

export type FormField = {
  name: string;
  kind: "text" | "checkbox" | "radio" | "choice";
  value: string | boolean;
  options: string[];
  multiline: boolean;
  max_length: number | null;
};

/** The fillable fields of an uploaded PDF, for PDF Form Filler. */
export async function formFields(fileId: string): Promise<FormField[]> {
  const response = await apiFetch(`${API_BASE}/api/v1/tools/form-fields`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ file_id: fileId }),
  });
  if (!response.ok) throw new ApiError(await readError(response));
  const body: { fields: FormField[] } = await response.json();
  return body.fields;
}

export type ShareLink = {
  share_id: string;
  filename: string;
  /** Epoch second the link stops working. */
  expires_at: number;
  /** Full public URL of the link. */
  url: string;
};

/** Makes a 24-hour public link to an uploaded PDF. */
export async function createShare(fileId: string): Promise<ShareLink> {
  const response = await apiFetch(`${API_BASE}/api/v1/shares`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ file_id: fileId }),
  });
  if (!response.ok) throw new ApiError(await readError(response));
  const body: Omit<ShareLink, "url"> & { path: string } = await response.json();
  return { ...body, url: `${API_BASE}${body.path}` };
}

/** Stops a share link working now. */
export async function revokeShare(shareId: string): Promise<void> {
  const response = await apiFetch(
    `${API_BASE}/api/v1/shares/${encodeURIComponent(shareId)}/revoke`,
    { method: "POST" },
  );
  if (!response.ok) throw new ApiError(await readError(response));
}
