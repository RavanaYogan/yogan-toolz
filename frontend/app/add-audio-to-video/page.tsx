"use client";

import { useState } from "react";

import { AUDIO_ACCEPT, AUDIO_HINT, VIDEO_HINT, durationOf } from "@/components/AudioControls";
import MultiInputTool from "@/components/MultiInputTool";
import UploadSlot from "@/components/UploadSlot";
import { Field, Slider, SubmitButton } from "@/components/ui";
import { VIDEO_ACCEPT } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

export default function AddAudioToVideoPage() {
  const [video, setVideo] = useState<UploadedFile[]>([]);
  const [audio, setAudio] = useState<UploadedFile[]>([]);
  const [audioStart, setAudioStart] = useState(0);
  const [originalVolume, setOriginalVolume] = useState(100);
  const [addedVolume, setAddedVolume] = useState(60);
  const audioSeconds = audio[0] ? durationOf(audio[0].details) : 0;

  return (
    <MultiInputTool
      title="Add audio to video"
      slug="add-audio-to-video"
      description="Mix music into a video over its own sound, each at its own volume."
      endpoint="add-audio-to-video"
      onReset={() => {
        setVideo([]);
        setAudio([]);
        setAudioStart(0);
      }}
    >
      {({ busy, run, setError }) => (
        <>
          <UploadSlot title="Video" kind="video" tool="add-audio-to-video" accept={VIDEO_ACCEPT} label="Upload your video" hint={VIDEO_HINT} files={video} onChange={setVideo} onError={setError} />
          <UploadSlot
            title="Audio to mix in"
            kind="audio"
            accept={AUDIO_ACCEPT}
            label="Upload the audio"
            hint={AUDIO_HINT}
            files={audio}
            onChange={(next) => {
              setAudio(next);
              setAudioStart(0);
            }}
            onError={setError}
          />
          <Field label="Video's own sound" hint="0% mutes it, 100% leaves it as it is.">
            <Slider ariaLabel="Video volume in percent" value={originalVolume} min={0} max={200} step={5} suffix="%" onChange={setOriginalVolume} />
          </Field>
          <Field label="Added audio" hint="Background music usually sits around 30% to 60%.">
            <Slider ariaLabel="Added audio volume in percent" value={addedVolume} min={0} max={200} step={5} suffix="%" onChange={setAddedVolume} />
          </Field>
          {audioSeconds > 1 && (
            <Field label="Start the audio from">
              <Slider
                ariaLabel="Audio start in seconds"
                value={audioStart}
                min={0}
                max={Number((audioSeconds - 0.5).toFixed(1))}
                step={0.1}
                suffix="s"
                onChange={(next) => setAudioStart(Number(next.toFixed(1)))}
              />
            </Field>
          )}
          <SubmitButton
            label="MIX AUDIO IN"
            busy={busy}
            disabled={video.length === 0 || audio.length === 0}
            onClick={() =>
              run({
                video_id: video[0].file_id,
                audio_id: audio[0].file_id,
                audio_start: audioStart,
                original_volume: originalVolume,
                added_volume: addedVolume,
              })
            }
          />
        </>
      )}
    </MultiInputTool>
  );
}
