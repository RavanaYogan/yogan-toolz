"use client";

import { useState } from "react";

import { AUDIO_ACCEPT, AUDIO_HINT, TimeWindow, durationOf } from "@/components/AudioControls";
import MultiInputTool from "@/components/MultiInputTool";
import { formatSeconds } from "@/components/SingleFileTool";
import UploadSlot from "@/components/UploadSlot";
import { SubmitButton } from "@/components/ui";
import { IMAGE_ACCEPT } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

const MAX_IMAGES = 20;

export default function ImagesToVideoPage() {
  const [images, setImages] = useState<UploadedFile[]>([]);
  const [audio, setAudio] = useState<UploadedFile[]>([]);
  const [start, setStart] = useState(0);
  const [length, setLength] = useState(15);

  const total = audio[0] ? durationOf(audio[0].details) : 0;
  const clip = total ? Math.min(length, Math.max(total - start, 0.1)) : length;

  function chooseAudio(next: UploadedFile[]) {
    setAudio(next);
    setStart(0);
    const seconds = next[0] ? durationOf(next[0].details) : 0;
    setLength(Number(Math.min(seconds || 15, 15).toFixed(1)));
  }

  return (
    <MultiInputTool
      title="Images + audio to video"
      slug="images-to-video"
      description="Set one or more pictures to a trimmed piece of music and get an MP4."
      endpoint="images-to-video"
      onReset={() => {
        setImages([]);
        chooseAudio([]);
      }}
    >
      {({ busy, run, setError }) => (
        <>
          <UploadSlot
            title="Pictures, in slideshow order"
            kind="image"
            accept={IMAGE_ACCEPT}
            label="Upload your images"
            hint="JPG, PNG, WEBP, TIFF, BMP or HEIC. Up to 20. The first one sets the video size."
            multiple
            max={MAX_IMAGES}
            files={images}
            onChange={setImages}
            onError={setError}
          />
          <UploadSlot
            title="Soundtrack"
            kind="audio"
            accept={AUDIO_ACCEPT}
            label="Upload your audio"
            hint={AUDIO_HINT}
            files={audio}
            onChange={chooseAudio}
            onError={setError}
          />
          {audio.length > 0 && (
            <TimeWindow
              label="Use this part of the audio"
              total={total}
              start={start}
              length={clip}
              onStart={setStart}
              onLength={setLength}
            />
          )}
          {images.length > 0 && audio.length > 0 && (
            <p className="mb-4 text-sm text-muted">
              {images.length} {images.length === 1 ? "picture" : "pictures"}, each shown for about{" "}
              {formatSeconds(clip / images.length)}.
            </p>
          )}
          <SubmitButton
            label="Make video"
            busy={busy}
            disabled={images.length === 0 || audio.length === 0}
            onClick={() =>
              run({
                image_ids: images.map((image) => image.file_id),
                audio_id: audio[0].file_id,
                start,
                duration: clip,
              })
            }
          />
        </>
      )}
    </MultiInputTool>
  );
}
