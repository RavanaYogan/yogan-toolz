import { ApiError } from "@/lib/api";
import type { ProcessResult, UploadedFile } from "@/lib/api";
import { MAX_VIDEO_MB } from "@/lib/site";

/** Standing in for a server id: this file was never uploaded. */
export const LOCAL_FILE_ID = "local";

const MEGABYTE = 1024 * 1024;

/** H.264 needs about this much more than the source's bitrate to look the same. */
const BITRATE_MARGIN = 1.1;
/** Newer codecs pack more into a bit than H.264 does. */
const BITRATE_MARGIN_NEWER_CODEC = 1.6;
/** Copied sound brings a few packets from before the cut to warm up the decoder; players skip them. */
const AUDIO_LEAD_IN_SECONDS = 0.25;

/** The compression slider's default, as on the server. */
const DEFAULT_CRF = 28;
/** Bits per second for 1080p at 30 fps with the slider at its default. */
const COMPRESSED_BITRATE = 5_000_000;
/** Most of the source's bitrate a compressed video may keep: at the default, and at the best quality. */
const COMPRESSED_SHARE = 0.5;
const COMPRESSED_SHARE_LIMIT = 0.9;

type Progress = (percent: number) => void;

export type LocalVideo = {
  file: UploadedFile;
  /** JPEG stills at `times` seconds, as data URLs; null where none could be read. */
  frames: (times: number[], width: number) => Promise<(string | null)[]>;
  /** Rejects once `signal` aborts. The result's `local_url` is an object URL the caller releases. */
  trim: (
    start: number,
    duration: number,
    onProgress: Progress,
    signal: AbortSignal,
  ) => Promise<ProcessResult>;
  /** Like `trim`. `crf` is the server's quality scale, which this only comes near. */
  compress: (
    crf: number,
    maxWidth: number | null,
    onProgress: Progress,
    signal: AbortSignal,
  ) => Promise<ProcessResult>;
  close: () => void;
};

/** H.264 only takes even sizes. */
function even(pixels: number): number {
  return Math.max(Math.round(pixels / 2) * 2, 2);
}

function formatBytes(count: number): string {
  if (count >= MEGABYTE) return `${(count / MEGABYTE).toFixed(1)} MB`;
  return `${Math.max(Math.floor(count / 1024), 1)} KB`;
}

/**
 * Opens a video for work in this browser, or returns null when it cannot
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
    NullTarget,
    Output,
    Quality,
    VideoSampleSink,
    VideoSampleSource,
    canEncodeAudio,
    canEncodeVideo,
  } = await import("mediabunny");

  const openInput = () => new Input({ source: new BlobSource(source), formats: ALL_FORMATS });
  const input = openInput();

  /** `redrawAs` resizes, and bakes in rotation; without it frames go to the encoder as decoded. */
  function pictureSource(bitrate: number, fps: number, redrawAs?: { width: number; height: number }) {
    return new VideoSampleSource({
      codec: "avc",
      quality: new Quality({ bitrate }),
      transform: redrawAs && { ...redrawAs, fit: "fill" },
      // Left out, browsers assume 30 fps: at 60 the file came out twice the size asked for.
      onEncoderConfig: (config) => {
        if (fps > 0) config.framerate = fps;
      },
    });
  }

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
    const size = { width: even(width), height: even(height) };
    const sourceBitrate = (source.size * 8) / seconds;
    const margin = (await video.getCodec()) === "avc" ? BITRATE_MARGIN : BITRATE_MARGIN_NEWER_CODEC;
    const { averagePacketRate: fps } = await video.computePacketStats(100);
    const quality = new Quality({ bitrate: Math.round(sourceBitrate * margin) });
    if (!(await canEncodeVideo("avc", { ...size, quality }))) return null;

    const audio = await input.getPrimaryAudioTrack();
    const copyAudio = audio !== null && (await audio.getCodec()) === "aac";
    if (audio && !copyAudio && !((await audio.canDecode()) && (await canEncodeAudio("aac")))) {
      return null;
    }

    const asDecoded =
      size.width === width &&
      size.height === height &&
      (await video.getSquarePixelWidth()) === (await video.getCodedWidth()) &&
      (await video.getSquarePixelHeight()) === (await video.getCodedHeight()) &&
      !(await video.getFlip());

    return {
      video,
      origin,
      seconds,
      width,
      height,
      size,
      sourceBitrate,
      margin,
      fps,
      hasAudio: audio !== null,
      rotation: await video.getRotation(),
      mustRedraw: !(asDecoded && (await encoderTakes(video, fps))),
    };
  }

  /** Some encoders refuse certain decoded frames, which redrawing them first gets around. */
  async function encoderTakes(video: ConstructorParameters<typeof VideoSampleSink>[0], fps: number) {
    const trial = new Output({ format: new Mp4OutputFormat(), target: new NullTarget() });
    const picture = pictureSource(1_000_000, fps);
    trial.addVideoTrack(picture);
    const frame = await new VideoSampleSink(video).getSample(await video.getFirstTimestamp());
    try {
      if (!frame) return false;
      await trial.start();
      await picture.add(frame);
      await trial.finalize();
      return true;
    } catch {
      await trial.cancel().catch(() => undefined);
      return false;
    } finally {
      frame?.close();
    }
  }

  const opened = await read().catch(() => null);
  if (!opened) {
    input.dispose();
    return null;
  }
  const { video, origin, seconds, width, height, size, sourceBitrate, margin, fps, hasAudio, rotation, mustRedraw } =
    opened;

  async function frames(times: number[], frameWidth: number) {
    const sink = new CanvasSink(video, { width: frameWidth, poolSize: 1 });
    const stills: (string | null)[] = [];
    for await (const frame of sink.canvasesAtTimestamps(times.map((time) => time + origin))) {
      const canvas = frame?.canvas;
      stills.push(canvas instanceof HTMLCanvasElement ? canvas.toDataURL("image/jpeg", 0.8) : null);
    }
    return stills;
  }

  /** Re-encodes a stretch of the video as an H.264 MP4. Sound is copied where it can be. */
  async function reencode(
    { start, duration, bitrate, resizeTo }: {
      start: number;
      duration: number;
      bitrate: number;
      resizeTo?: { width: number; height: number };
    },
    onProgress: Progress,
    signal: AbortSignal,
  ): Promise<ArrayBuffer> {
    const from = origin + start;
    // Open-ended to the end of the file: a last frame of unknown length would fall outside an exact end.
    const to = start + duration < seconds ? from + duration : Infinity;
    const redrawAs = resizeTo ?? (mustRedraw ? size : undefined);
    const ownInput = openInput();
    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat(), target });
    const picture = pictureSource(bitrate, fps, redrawAs);
    output.addVideoTrack(picture, { rotation: redrawAs ? 0 : rotation });
    let stopped = false;
    let stop = () => {
      stopped = true;
    };

    async function encodePicture() {
      const track = await ownInput.getPrimaryVideoTrack();
      if (!track) throw new Error("The picture is gone");
      for await (const frame of new VideoSampleSink(track).samples(from, to)) {
        try {
          if (stopped) return;
          const shownFrom = Math.max(frame.timestamp, from);
          const shownTo = Math.min(frame.timestamp + frame.duration, to);
          if (shownFrom >= shownTo && frame.duration > 0) continue;
          frame.setTimestamp(shownFrom - from);
          frame.setDuration(Math.max(shownTo - shownFrom, 0));
          await picture.add(frame);
          onProgress(Math.min(Math.floor(((shownTo - from) / duration) * 100), 99));
        } finally {
          frame.close();
        }
      }
      picture.close();
    }

    try {
      const sound = await Conversion.init({
        input: ownInput,
        output,
        composable: true,
        tracks: "primary",
        trim: { start: from, end: Number.isFinite(to) ? to : undefined },
        video: { discard: true },
        audio: { codec: "aac" },
        copy: { boundaryTolerance: AUDIO_LEAD_IN_SECONDS },
        showWarnings: false,
      });
      if (sound.utilizedTracks.length < (hasAudio ? 1 : 0)) throw new Error("The sound cannot be converted");
      stop = () => {
        if (!stopped) void sound.cancel();
        stopped = true;
      };
      signal.addEventListener("abort", stop);
      signal.throwIfAborted();
      await output.start();
      await Promise.all([encodePicture(), sound.execute()]);
      signal.throwIfAborted();
      await output.finalize();
      if (!target.buffer?.byteLength) throw new Error("Nothing was written");
      return target.buffer;
    } catch (error) {
      stop();
      await output.cancel().catch(() => undefined);
      throw error;
    } finally {
      signal.removeEventListener("abort", stop);
      ownInput.dispose();
    }
  }

  /** Runs one job and words its failure. `verb` is what the user asked for: "trim". */
  async function run(
    verb: string,
    suffix: string,
    signal: AbortSignal,
    job: () => Promise<ArrayBuffer>,
    details: (result: ArrayBuffer) => Record<string, string>,
  ): Promise<ProcessResult> {
    let result: ArrayBuffer;
    try {
      result = await job();
    } catch {
      if (signal.aborted) throw new ApiError("Cancelled.");
      const fallback =
        source.size > MAX_VIDEO_MB * MEGABYTE
          ? `The server takes up to ${MAX_VIDEO_MB} MB.`
          : `Pick it again to ${verb} it on the server.`;
      throw new ApiError(`This browser could not ${verb} the video. ${fallback}`);
    }
    return {
      status: "completed",
      result_id: LOCAL_FILE_ID,
      filename: `${source.name.replace(/\.[^.]+$/, "")}_${suffix}.mp4`,
      page_count: null,
      file_count: null,
      details: details(result),
      local_url: URL.createObjectURL(new Blob([result], { type: "video/mp4" })),
    };
  }

  function compressedBitrate(crf: number, frame: { width: number; height: number }): number {
    // Six steps halve or double the size, as they do for the server's encoder.
    const step = 2 ** ((DEFAULT_CRF - crf) / 6);
    const forPicture =
      COMPRESSED_BITRATE *
      ((frame.width * frame.height) / (1920 * 1080)) ** 0.75 *
      ((fps || 30) / 30) ** 0.6 *
      step;
    const share = Math.min(COMPRESSED_SHARE * step * (margin / BITRATE_MARGIN), COMPRESSED_SHARE_LIMIT);
    return Math.round(Math.min(forPicture, sourceBitrate * share));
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
    trim: (start, duration, onProgress, signal) =>
      run(
        "trim",
        "trimmed",
        signal,
        () => reencode({ start, duration, bitrate: Math.round(sourceBitrate * margin) }, onProgress, signal),
        () => ({ Start: `${start.toFixed(1)}s`, Length: `${duration.toFixed(1)}s` }),
      ),
    compress: (crf, maxWidth, onProgress, signal) => {
      const resizeTo =
        maxWidth !== null && width > maxWidth
          ? { width: even(maxWidth), height: even((height * maxWidth) / width) }
          : undefined;
      const bitrate = compressedBitrate(crf, resizeTo ?? size);
      return run(
        "compress",
        "compressed",
        signal,
        () => reencode({ start: 0, duration: seconds, bitrate, resizeTo }, onProgress, signal),
        (result) => ({
          "Original size": formatBytes(source.size),
          "New size": formatBytes(result.byteLength),
          Saved: `${Math.round(Math.max(1 - result.byteLength / source.size, 0) * 100)}%`,
        }),
      );
    },
    close: () => input.dispose(),
  };
}
