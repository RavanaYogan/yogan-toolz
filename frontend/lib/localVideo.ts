import type { ConversionOptions } from "mediabunny";

import { ApiError } from "@/lib/api";
import type { ProcessResult, UploadedFile } from "@/lib/api";
import { MAX_VIDEO_MB } from "@/lib/site";

/** Standing in for a server id: this file was never uploaded. */
export const LOCAL_FILE_ID = "local";

const MEGABYTE = 1024 * 1024;

/** What goes into each format, as on the server. Browsers cannot write its AVI. */
const CODECS = {
  mp4: { video: "avc", audio: "aac" },
  mov: { video: "avc", audio: "aac" },
  mkv: { video: "avc", audio: "aac" },
  webm: { video: "vp9", audio: "opus" },
} as const;
const CODEC_NAMES = { avc: "H.264", vp9: "VP9", aac: "AAC", opus: "Opus" };

export type LocalFormat = keyof typeof CODECS;
type PictureCodec = (typeof CODECS)[LocalFormat]["video"];
type Frame = { width: number; height: number };
type Region = Frame & { left: number; top: number };

/** H.264 needs about this much more than the source's bitrate to look the same. */
const BITRATE_MARGIN = 1.1;
/** Newer codecs pack more into a bit than H.264 does. */
const BITRATE_MARGIN_NEWER_CODEC = 1.6;
/** Share of that bitrate VP9 gets. Beyond it the file grows and the picture hardly gains. */
const VP9_SHARE = 0.7;
/** Copied sound brings a few packets from before the cut to warm up the decoder; players skip them. */
const AUDIO_LEAD_IN_SECONDS = 0.25;

/** The compression slider's default, as on the server. */
const DEFAULT_CRF = 28;
/** Bits per second for 1080p at 30 fps with the slider at its default. */
const COMPRESSED_BITRATE = 5_000_000;
/** Most of the source's bitrate a compressed video may keep: at the default, and at the best quality. */
const COMPRESSED_SHARE = 0.5;
const COMPRESSED_SHARE_LIMIT = 0.9;

/** Up to about this size an MP4 is held in memory, to put its index first so that it streams. */
const INDEX_FIRST_LIMIT_BYTES = 200 * MEGABYTE;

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
  /** Like `trim`, for the part of the frame inside `region`. */
  crop: (region: Region, onProgress: Progress, signal: AbortSignal) => Promise<ProcessResult>;
  /** The formats `convert` can write here. */
  formats: LocalFormat[];
  /** Like `trim`. Picture and sound that already suit the format are copied, not re-encoded. */
  convert: (format: LocalFormat, onProgress: Progress, signal: AbortSignal) => Promise<ProcessResult>;
  close: () => void;
};

export function isOverUploadLimit(file: File): boolean {
  return file.size > MAX_VIDEO_MB * MEGABYTE;
}

type Written = { file: Blob; pictureCopied: boolean };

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
    CanvasSink,
    Conversion,
    Input,
    MkvOutputFormat,
    MovOutputFormat,
    Mp4OutputFormat,
    NullTarget,
    Output,
    Quality,
    StreamTarget,
    VideoSampleSink,
    VideoSampleSource,
    WebMOutputFormat,
    canEncodeAudio,
    canEncodeVideo,
  } = await import("mediabunny");

  const openInput = () => new Input({ source: new BlobSource(source), formats: ALL_FORMATS });
  const input = openInput();

  /** `redrawAs` crops, resizes, and bakes in rotation; without it frames go to the encoder as decoded. */
  function pictureSource(
    codec: PictureCodec,
    bitrate: number,
    fps: number,
    redrawAs?: Frame & { crop?: Region },
  ) {
    return new VideoSampleSource({
      codec,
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
    const videoCodec = await video.getCodec();
    const margin = videoCodec === "avc" ? BITRATE_MARGIN : BITRATE_MARGIN_NEWER_CODEC;
    const { averagePacketRate: fps } = await video.computePacketStats(100);
    const quality = new Quality({ bitrate: Math.round(sourceBitrate * margin) });
    if (!(await canEncodeVideo("avc", { ...size, quality }))) return null;

    const audio = await input.getPrimaryAudioTrack();
    const audioCodec = audio && (await audio.getCodec());
    const canWriteSound = async (codec: "aac" | "opus") =>
      !audio || audioCodec === codec || ((await audio.canDecode()) && (await canEncodeAudio(codec)));
    if (!(await canWriteSound("aac"))) return null;
    const writesWebm =
      (videoCodec === "vp9" || (await canEncodeVideo("vp9", { ...size, quality }))) &&
      (await canWriteSound("opus"));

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
      audioCodec,
      writesWebm,
      rotation: await video.getRotation(),
      asDecoded,
    };
  }

  const opened = await read().catch(() => null);
  if (!opened) {
    input.dispose();
    return null;
  }
  const { video, origin, seconds, width, height, size, asDecoded, rotation } = opened;
  const { sourceBitrate, margin, fps, audioCodec, writesWebm } = opened;
  /** What it takes to look the same as the source in H.264. */
  const fullBitrate = Math.round(sourceBitrate * margin);

  /** Some encoders refuse certain decoded frames, which redrawing them first gets around. */
  async function encoderTakesFrames(codec: PictureCodec) {
    const trial = new Output({ format: new MkvOutputFormat(), target: new NullTarget() });
    const picture = pictureSource(codec, 1_000_000, fps);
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

  async function frames(times: number[], frameWidth: number) {
    const sink = new CanvasSink(video, { width: frameWidth, poolSize: 1 });
    const stills: (string | null)[] = [];
    for await (const frame of sink.canvasesAtTimestamps(times.map((time) => time + origin))) {
      const canvas = frame?.canvas;
      stills.push(canvas instanceof HTMLCanvasElement ? canvas.toDataURL("image/jpeg", 0.8) : null);
    }
    return stills;
  }

  /** Writes a stretch of the video as a new file. Sound is copied where it can be, and with `copy` the picture too. */
  async function write(
    { start = 0, duration = seconds, format = "mp4", bitrate = fullBitrate, redrawAs, copy = false }: {
      start?: number;
      duration?: number;
      format?: LocalFormat;
      bitrate?: number;
      redrawAs?: Frame & { crop?: Region };
      copy?: boolean;
    },
    onProgress: Progress,
    signal: AbortSignal,
  ): Promise<Written> {
    const codecs = CODECS[format];
    const from = origin + start;
    // Open-ended to the end of the file: a last frame of unknown length would fall outside an exact end.
    const to = start + duration < seconds ? from + duration : Infinity;
    const report = (share: number) => onProgress(Math.min(Math.floor(share * 100), 99));
    const fastStart = (bitrate * duration) / 8 < INDEX_FIRST_LIMIT_BYTES && "in-memory";
    const outputFormat = {
      mp4: () => new Mp4OutputFormat({ fastStart }),
      mov: () => new MovOutputFormat({ fastStart }),
      mkv: () => new MkvOutputFormat(),
      webm: () => new WebMOutputFormat(),
    }[format]();

    // Browsers may keep Blobs on disk. One buffer took three times the file's size in memory.
    let written = new Blob([]);
    const target = new StreamTarget(
      new WritableStream({
        write({ data, position }) {
          if (position > written.size) throw new Error("A part is missing");
          written = new Blob([written.slice(0, position), data, written.slice(position + data.byteLength)]);
        },
      }),
      { chunked: true },
    );

    const ownInput = openInput();
    const output = new Output({ format: outputFormat, target });
    const convertTracks = (options: Pick<ConversionOptions, "video" | "audio" | "copy">) =>
      Conversion.init({
        input: ownInput,
        output,
        composable: true,
        tracks: "primary",
        trim: { start: from, end: Number.isFinite(to) ? to : undefined },
        showWarnings: false,
        ...options,
      });
    let stopped = false;
    let stop = () => {
      stopped = true;
    };

    async function addEncodedPicture() {
      const usableAsDecoded = async () =>
        asDecoded &&
        (rotation === 0 || outputFormat.supportsVideoTransformationMetadata) &&
        (await encoderTakesFrames(codecs.video));
      const drawn = redrawAs ?? ((await usableAsDecoded()) ? undefined : size);
      const picture = pictureSource(codecs.video, bitrate, fps, drawn);
      output.addVideoTrack(picture, { rotation: drawn ? 0 : rotation });

      return async () => {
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
            report((shownTo - from) / duration);
          } finally {
            frame.close();
          }
        }
        picture.close();
      };
    }

    try {
      const copied = copy
        ? await convertTracks({
            video: { codec: codecs.video },
            audio: { discard: true },
            copy: { mode: "forced" },
          })
        : null;
      if (copied) copied.onProgress = report;
      const pictureCopied = copied !== null && copied.utilizedTracks.length > 0;
      const writePicture = pictureCopied ? () => copied.execute() : await addEncodedPicture();

      const sound = await convertTracks({
        video: { discard: true },
        audio: { codec: codecs.audio },
        copy: {
          boundaryTolerance: AUDIO_LEAD_IN_SECONDS,
          // MKV has no room before zero, where the lead-in goes.
          boundaryPolicy: outputFormat.negativeTimestampSupport === "full" ? "expand" : "shrink",
        },
      });
      if (sound.utilizedTracks.length < (audioCodec ? 1 : 0)) throw new Error("The sound cannot be converted");

      stop = () => {
        if (!stopped) {
          void sound.cancel();
          void copied?.cancel();
        }
        stopped = true;
      };
      signal.addEventListener("abort", stop);
      signal.throwIfAborted();
      await output.start();
      await Promise.all([writePicture(), sound.execute()]);
      signal.throwIfAborted();
      await output.finalize();
      if (!written.size) throw new Error("Nothing was written");
      return { file: new Blob([written], { type: outputFormat.mimeType }), pictureCopied };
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
    ending: string,
    signal: AbortSignal,
    job: () => Promise<Written>,
    details: (result: Written) => Record<string, string>,
  ): Promise<ProcessResult> {
    let result: Written;
    try {
      result = await job();
    } catch {
      if (signal.aborted) throw new ApiError("Cancelled.");
      const fallback = isOverUploadLimit(source)
        ? `The server takes up to ${MAX_VIDEO_MB} MB.`
        : `Pick it again to ${verb} it on the server.`;
      throw new ApiError(`This browser could not ${verb} the video. ${fallback}`);
    }
    return {
      status: "completed",
      result_id: LOCAL_FILE_ID,
      filename: `${source.name.replace(/\.[^.]+$/, "")}${ending}`,
      page_count: null,
      file_count: null,
      details: details(result),
      local_url: URL.createObjectURL(result.file),
    };
  }

  function compressedBitrate(crf: number, frame: Frame): number {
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
        "_trimmed.mp4",
        signal,
        () => write({ start, duration }, onProgress, signal),
        () => ({ Start: `${start.toFixed(1)}s`, Length: `${duration.toFixed(1)}s` }),
      ),
    compress: (crf, maxWidth, onProgress, signal) => {
      const redrawAs =
        maxWidth !== null && width > maxWidth
          ? { width: even(maxWidth), height: even((height * maxWidth) / width) }
          : undefined;
      const bitrate = compressedBitrate(crf, redrawAs ?? size);
      return run(
        "compress",
        "_compressed.mp4",
        signal,
        () => write({ bitrate, redrawAs }, onProgress, signal),
        ({ file }) => ({
          "Original size": formatBytes(source.size),
          "New size": formatBytes(file.size),
          Saved: `${Math.round(Math.max(1 - file.size / source.size, 0) * 100)}%`,
        }),
      );
    },
    crop: (region, onProgress, signal) => {
      const frame = { width: region.width - (region.width % 2), height: region.height - (region.height % 2) };
      // The part kept is usually the busy part, so its bitrate falls more slowly than its area.
      const bitrate = Math.round(fullBitrate * Math.sqrt((frame.width * frame.height) / (width * height)));
      return run(
        "crop",
        "_cropped.mp4",
        signal,
        () => write({ bitrate, redrawAs: { ...frame, crop: { ...region, ...frame } } }, onProgress, signal),
        () => ({ Size: `${frame.width}x${frame.height}`, Position: `${region.left},${region.top}` }),
      );
    },
    formats: writesWebm ? ["mp4", "mov", "mkv", "webm"] : ["mp4", "mov", "mkv"],
    convert: (format, onProgress, signal) => {
      const codecs = CODECS[format];
      const bitrate = codecs.video === "vp9" ? Math.round(fullBitrate * VP9_SHARE) : fullBitrate;
      const named = (codec: keyof typeof CODEC_NAMES, copied: boolean) =>
        copied ? `${CODEC_NAMES[codec]}, copied` : CODEC_NAMES[codec];
      return run(
        "convert",
        `.${format}`,
        signal,
        () => write({ format, bitrate, copy: true }, onProgress, signal),
        ({ pictureCopied }) => ({
          Format: format.toUpperCase(),
          "Video codec": named(codecs.video, pictureCopied),
          ...(audioCodec && { "Audio codec": named(codecs.audio, audioCodec === codecs.audio) }),
        }),
      );
    },
    close: () => input.dispose(),
  };
}
