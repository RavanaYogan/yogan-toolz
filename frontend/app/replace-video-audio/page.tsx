"use client";

import { useState } from "react";

import { AUDIO_ACCEPT, AUDIO_HINT, VIDEO_HINT, durationOf } from "@/components/AudioControls";
import MultiInputTool from "@/components/MultiInputTool";
import UploadSlot from "@/components/UploadSlot";
import { Field, Slider, SubmitButton } from "@/components/ui";
import { VIDEO_ACCEPT } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

export default function ReplaceVideoAudioPage() {
  const [video, setVideo] = useState<UploadedFile[]>([]);
  const [audio, setAudio] = useState<UploadedFile[]>([]);
  const [audioStart, setAudioStart] = useState(0);
  const audioSeconds = audio[0] ? durationOf(audio[0].details) : 0;

  return (
    <MultiInputTool
      title="Replace video audio"
      slug="replace-video-audio"
      description="Swap a video's sound for a new song or voice-over."
      endpoint="replace-video-audio"
      onReset={() => {
        setVideo([]);
        setAudio([]);
        setAudioStart(0);
      }}
    >
      {({ busy, run, setError }) => (
        <>
          <UploadSlot title="Video" kind="video" tool="replace-video-audio" accept={VIDEO_ACCEPT} label="Upload your video" hint={VIDEO_HINT} files={video} onChange={setVideo} onError={setError} />
          <UploadSlot
            title="New audio"
            kind="audio"
            accept={AUDIO_ACCEPT}
            label="Upload the new audio"
            hint={AUDIO_HINT}
            files={audio}
            onChange={(next) => {
              setAudio(next);
              setAudioStart(0);
            }}
            onError={setError}
          />
          {audioSeconds > 1 && (
            <Field label="Start the audio from" hint="Shorter audio ends in silence; longer audio is cut at the video's end.">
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
            label="REPLACE AUDIO"
            busy={busy}
            disabled={video.length === 0 || audio.length === 0}
            onClick={() => run({ video_id: video[0].file_id, audio_id: audio[0].file_id, audio_start: audioStart })}
          />
        </>
      )}
    </MultiInputTool>
  );
}
