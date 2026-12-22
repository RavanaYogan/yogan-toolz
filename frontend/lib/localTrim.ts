import { ApiError } from "@/lib/api";
import type { ProcessResult, UploadedFile } from "@/lib/api";

/** Standing in for a server id: this file was never uploaded. */
export const LOCAL_FILE_ID = "local";

/** H.264 needs about this much more than the source's bitrate to look the same. */
const BITRATE_MARGIN = 1.1;
/** Newer codecs pack more into a bit than H.264 does. */
const BITRATE_MARGIN_NEWER_CODEC = 1.6;
/** Copied sound brings a few packets from before the cut to warm up the decoder; players skip them. */
const AUDIO_LEAD_IN_SECONDS = 0.25;

export type LocalVideo = {
  file: UploadedFile;
  /** JPEG stills at `times` seconds, as data URLs; null where none could be read. */
  frames: (times: number[], width: number) => Promise<(string | null)[]>;
  /** Rejects once `signal` aborts. The result's `local_url` is an object URL the caller releases. */
  trim: (
    start: number,
    duration: number,
    onProgress: (percent: number) => void,
    signal: AbortSignal,
  ) => Promise<ProcessResult>;
  close: () => void;
};

/**
 * Opens a video for trimming in this browser, or returns null when it cannot
 * read or re-encode it here, in which case the server has to do it.
 */
export async function openLocalVideo(source: File): Promise<LocalVideo | null> {
  const {
    ALL_FORMATS,
    BlobSource,
    BufferTarget,
    CanvasSink,
    Conversion,
    Input,
    Mp4OutputFormat,
    Output,
    Quality,
    canEncodeAudio,
    canEncodeVideo,
  } = await import("mediabunny");

  const openInput = () => new Input({ source: new BlobSource(source), formats: ALL_FORMATS });
  const input = openInput();

  async function read() {
    if (!(await input.canRead())) return null;
    const video = await input.getPrimaryVideoTrack();
    // An 8-bit re-encode would wash out HDR colours.
    if (!video || !(await video.canDecode()) || (await video.hasHighDynamicRange())) return null;

    const origin = Math.max(await input.getFirstTimestamp(), 0);
    const seconds = (await input.computeDuration()) - origin;
    if (!(seconds > 0)) return null;

    const width = await video.getDisplayWidth();
    const height = await video.getDisplayHeight();
    const codec = await video.getCodec();
    const margin = codec === "avc" ? BITRATE_MARGIN : BITRATE_MARGIN_NEWER_CODEC;
    const bitrate = Math.round(((source.size * 8) / seconds) * margin);
    const quality = new Quality({ bitrate });
    if (!(await canEncodeVideo("avc", { width, height, quality }))) return null;

    const audio = await input.getPrimaryAudioTrack();
    const copyAudio = audio !== null && (await audio.getCodec()) === "aac";
    if (audio && !copyAudio && !((await audio.canDecode()) && (await canEncodeAudio("aac")))) {
      return null;
    }
    const { averagePacketRate } = await video.computePacketStats(100);
    return { video, origin, seconds, width, height, quality, hasAudio: audio !== null, fps: averagePacketRate };
  }

  const opened = await read().catch(() => null);
  if (!opened) {
    input.dispose();
    return null;
  }
  const { video, origin, seconds, width, height, quality, hasAudio, fps } = opened;

  async function frames(times: number[], frameWidth: number) {
    const sink = new CanvasSink(video, { width: frameWidth, poolSize: 1 });
    const stills: (string | null)[] = [];
    for await (const frame of sink.canvasesAtTimestamps(times.map((time) => time + origin))) {
      const canvas = frame?.canvas;
      stills.push(canvas instanceof HTMLCanvasElement ? canvas.toDataURL("image/jpeg", 0.8) : null);
    }
    return stills;
  }

  async function trim(
    start: number,
    duration: number,
    onProgress: (percent: number) => void,
    signal: AbortSignal,
  ): Promise<ProcessResult> {
    const target = new BufferTarget();
    const trimInput = openInput();
    try {
      const conversion = await Conversion.init({
        input: trimInput,
        output: new Output({ format: new Mp4OutputFormat(), target }),
        tracks: "primary",
        trim: { start: origin + start, end: origin + start + duration },
        // Copied video can only start at a key frame, which would keep footage
        // from before the chosen start. Only sound may be copied.
        video: { codec: "avc", quality, forceTranscode: true },
        audio: { codec: "aac" },
        copy: { boundaryTolerance: AUDIO_LEAD_IN_SECONDS },
        showWarnings: false,
      });
      // "primary" leaves other tracks out on purpose; one missing from these would lose picture or sound.
      if (conversion.utilizedTracks.length < (hasAudio ? 2 : 1)) {
        throw new Error("A track cannot be converted");
      }
      conversion.onProgress = (fraction) => onProgress(Math.min(Math.floor(fraction * 100), 99));
      const cancel = () => void conversion.cancel();
      signal.addEventListener("abort", cancel);
      try {
        signal.throwIfAborted();
        await conversion.execute();
      } finally {
        signal.removeEventListener("abort", cancel);
      }
      if (!target.buffer?.byteLength) throw new Error("Nothing was written");
    } catch {
      if (signal.aborted) throw new ApiError("Trim cancelled.");
      throw new ApiError("This browser could not trim the video. Pick it again to trim it on the server.");
    } finally {
      trimInput.dispose();
    }

    return {
      status: "completed",
      result_id: LOCAL_FILE_ID,
      filename: `${source.name.replace(/\.[^.]+$/, "")}_trimmed.mp4`,
      page_count: null,
      file_count: null,
      details: { Start: `${start.toFixed(1)}s`, Length: `${duration.toFixed(1)}s` },
      local_url: URL.createObjectURL(new Blob([target.buffer], { type: "video/mp4" })),
    };
  }

  return {
    file: {
      file_id: LOCAL_FILE_ID,
      filename: source.name,
      page_count: 0,
      encrypted: false,
      kind: "video",
      details: {
        duration_seconds: seconds.toFixed(2),
        resolution: `${width}x${height}`,
        fps: fps.toFixed(2),
      },
    },
    frames,
    trim,
    close: () => input.dispose(),
  };
}
