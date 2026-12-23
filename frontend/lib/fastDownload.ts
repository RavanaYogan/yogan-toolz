/**
 * Extra addresses of the API, for downloads in pieces. The tunnel in front of the
 * API slows each connection, not the total, and browsers open six per address.
 * They must speak HTTP/1.1: over HTTP/2 all pieces would share one connection.
 */
const BASES = (process.env.NEXT_PUBLIC_DOWNLOAD_BASES ?? "")
  .split(",")
  .map((base) => base.trim().replace(/\/$/, ""))
  .filter(Boolean);

const CONNECTIONS_PER_BASE = 6;
const MIN_PIECE_BYTES = 32 * 1024;
/** Bigger files get bigger pieces instead of more, since the server logs every request. */
const MAX_PIECES = 64;
const ATTEMPTS = 4;
/** A connection that delivers nothing for this long is given up. */
const STALL_MS = 20_000;
/**
 * Serves every Instagram file. The nearby servers that Instagram's links name redirect
 * a phone's video request to an address that browsers then block.
 */
const INSTAGRAM_HOST = "scontent.cdninstagram.com";

export const canDownloadInPieces = BASES.length > 0;

/** Reads up to `limit` bytes of a response, reporting each arrival. */
async function readBytes(
  response: Response,
  limit: number,
  onBytes: (count: number) => void,
  stillAlive: () => void,
): Promise<Blob> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("No body");
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let received = 0;
  while (received < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    stillAlive();
    const part = value.subarray(0, limit - received);
    parts.push(part);
    received += part.byteLength;
    onBytes(part.byteLength);
  }
  if (received < limit) throw new Error("The connection closed early");
  await reader.cancel();
  return new Blob(parts);
}

/** One request, given up when it stalls. `receive` gets the response and a sign-of-life callback. */
async function request<Result>(
  address: string,
  init: RequestInit,
  signals: AbortSignal[],
  receive: (response: Response, stillAlive: () => void) => Promise<Result>,
): Promise<Result> {
  const stalled = new AbortController();
  let timer = setTimeout(() => stalled.abort(), STALL_MS);
  const stillAlive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => stalled.abort(), STALL_MS);
  };
  try {
    const response = await fetch(address, {
      ...init,
      // Chrome's cache lets only one request at a time through for the same address.
      cache: "no-store",
      signal: AbortSignal.any([...signals, stalled.signal]),
    });
    return await receive(response, stillAlive);
  } finally {
    clearTimeout(timer);
  }
}

/** Saves a file under `filename`. The browser ignores the name for another site's address. */
export function saveFile(url: string, filename?: string) {
  const link = document.createElement("a");
  link.href = url;
  if (filename) link.download = filename;
  link.click();
}

/** Downloads files from Instagram's servers or the Pinterest relay. Rejects when one does not work. */
export async function downloadDirect(
  urls: string[],
  onProgress: (percent: number) => void,
  signal: AbortSignal,
): Promise<Blob[]> {
  // Instagram's servers refuse a request that names another site as the page it came from.
  const init: RequestInit = { referrerPolicy: "no-referrer" };
  const done = urls.map(() => 0);
  const failure = new AbortController();
  const signals = [signal, failure.signal];

  function fetchFile(address: string, index: number): Promise<Blob> {
    done[index] = 0;
    return request(address, init, signals, async (response, stillAlive) => {
      const total = Number(response.headers.get("Content-Length"));
      if (!response.ok || !total) throw new Error(`Status ${response.status}`);
      const count = (bytes: number) => {
        done[index] += bytes / total;
        const share = done.reduce((sum, part) => sum + part, 0) / urls.length;
        onProgress(Math.min(Math.floor(share * 100), 99));
      };
      const file = await readBytes(response, total, count, stillAlive);
      return file.slice(0, file.size, response.headers.get("Content-Type") ?? "");
    });
  }

  async function fetchFromEither(url: string, index: number): Promise<Blob> {
    const address = new URL(url);
    if (!/\.(fbcdn\.net|cdninstagram\.com)$/.test(address.hostname)) return fetchFile(url, index);
    address.hostname = INSTAGRAM_HOST;
    try {
      return await fetchFile(address.href, index);
    } catch (error) {
      if (signals.some((stop) => stop.aborted)) throw error;
      return fetchFile(url, index);
    }
  }

  try {
    return await Promise.all(urls.map(fetchFromEither));
  } catch (error) {
    // The caller now fetches the whole post another way, so the other files must stop.
    failure.abort();
    throw error;
  }
}

/**
 * Downloads an API file over many connections at once. `url` is its normal address,
 * `size` its length in bytes when known; without it, one more request asks for it.
 * Rejects when that does not work, and the caller then falls back to `url`.
 */
export async function downloadInPieces(
  url: string,
  size: number | null | undefined,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
): Promise<Blob> {
  const { pathname, search } = new URL(url);
  const addresses = BASES.map((base) => `${base}${pathname}${search}`);
  const failure = new AbortController();
  const signals = [signal, failure.signal];
  let total = size ?? 0;
  let type = "";
  let received = 0;

  /** Tries again on a new connection, each time at the next address. */
  async function retrying<Result>(first: number, attempt: (address: string) => Promise<Result>): Promise<Result> {
    for (let tried = 1; ; tried++) {
      try {
        return await attempt(addresses[(first + tried - 1) % addresses.length]);
      } catch (error) {
        if (signal.aborted || failure.signal.aborted || tried >= ATTEMPTS) throw error;
      }
    }
  }

  async function piece(address: string, from: number, length: number): Promise<Blob> {
    let counted = 0;
    const count = (bytes: number) => {
      counted += bytes;
      received += bytes;
      onProgress(Math.min(Math.floor((received / total) * 100), 99));
    };
    try {
      const headers = { Range: `bytes=${from}-${from + length - 1}` };
      return await request(address, { headers }, signals, (response, stillAlive) => {
        if (response.status !== 206) throw new Error(`Status ${response.status}`);
        type = response.headers.get("Content-Type") ?? "";
        return readBytes(response, length, count, stillAlive);
      });
    } catch (error) {
      received -= counted;
      throw error;
    }
  }

  // A plain request, because the size in a partial response is hidden from other sites' pages.
  total ||= await retrying(0, (address) =>
    request(address, {}, signals, async (response) => {
      const length = Number(response.headers.get("Content-Length"));
      await response.body?.cancel();
      if (!response.ok || !length) throw new Error("The size is unknown");
      return length;
    }),
  );

  const pieceBytes = Math.max(MIN_PIECE_BYTES, Math.ceil(total / MAX_PIECES));
  const pieces: Blob[] = new Array(Math.ceil(total / pieceBytes));
  let next = 0;
  async function work() {
    while (next < pieces.length) {
      const index = next++;
      const from = index * pieceBytes;
      const length = Math.min(pieceBytes, total - from);
      pieces[index] = await retrying(index, (address) => piece(address, from, length));
    }
  }
  try {
    await Promise.all(Array.from({ length: BASES.length * CONNECTIONS_PER_BASE }, work));
  } catch (error) {
    failure.abort();
    throw error;
  }
  return new Blob(pieces, { type });
}
