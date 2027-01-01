"use client";

import { useState } from "react";
import { FlipHorizontal2, FlipVertical2, Ban } from "lucide-react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, SubmitButton } from "@/components/ui";
import { IMAGE_ACCEPT, runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

type Angle = "0" | "90" | "180" | "270";
type Flip = "none" | "horizontal" | "vertical";

function Controls({
  busy,
  run,
}: {
  file: UploadedFile;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
}) {
  const [angle, setAngle] = useState<Angle>("90");
  const [flip, setFlip] = useState<Flip>("none");

  const nothingToDo = angle === "0" && flip === "none";

  return (
    <>
      <Field label="Rotation">
        <RadioRow
          name="angle"
          value={angle}
          onChange={setAngle}
          options={[
            { value: "0", label: "None" },
            { value: "90", label: "90° clockwise" },
            { value: "180", label: "180° (upside down)" },
            { value: "270", label: "270° clockwise (90° counter-clockwise)" },
          ]}
        />
      </Field>

      <Field label="Flip" hint="Applied after the rotation.">
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { value: "none", label: "None", icon: Ban },
              { value: "horizontal", label: "Horizontal", icon: FlipHorizontal2 },
              { value: "vertical", label: "Vertical", icon: FlipVertical2 },
            ] as const
          ).map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={flip === value}
              onClick={() => setFlip(value)}
              className={`flex flex-col items-center gap-2 rounded-2xl px-3 py-4 text-xs font-medium transition-all duration-300 ${
                flip === value
                  ? "bg-accent/[0.1] text-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.24),inset_0_0_0_1px_rgb(var(--accent-rgb)/0.5),0_14px_30px_-20px_rgb(var(--accent-rgb)/0.9)]"
                  : "bg-ink/[0.035] text-muted shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.12)] hover:bg-accent/[0.07]"
              }`}
            >
              <Icon size={17} aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </Field>

      {nothingToDo && (
        <p className="mb-4 text-sm text-accent">
          Pick a rotation or a flip — otherwise there is nothing to change.
        </p>
      )}

      <SubmitButton
        label="Apply"
        busy={busy}
        disabled={nothingToDo}
        onClick={() => run({ angle: Number(angle), flip })}
      />
    </>
  );
}

export default function RotateFlipImagePage() {
  return (
    <SingleFileTool
      title="Rotate & flip"
      slug="rotate-flip-image"
      description="Turn a picture in quarter steps, or mirror it."
      endpoint="rotate-flip-image"
      kind="image"
      accept={IMAGE_ACCEPT}
      uploadLabel="Upload your image"
      uploadHint="JPG, PNG, WEBP, TIFF, BMP and HEIC. Up to 100 MB."
      onRun={runTool}
      controls={({ file, busy, run }) => (
        <Controls key={file.file_id} file={file} busy={busy} run={run} />
      )}
    />
  );
}
