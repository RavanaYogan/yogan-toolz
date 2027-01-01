"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, Slider, SubmitButton, TextInput } from "@/components/ui";
import { IMAGE_ACCEPT, runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

type Method = "auto" | "colour";

const HEX = /^#?[0-9a-fA-F]{6}$/;

function Controls({
  busy,
  run,
}: {
  file: UploadedFile;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
}) {
  const [method, setMethod] = useState<Method>("auto");
  const [tolerance, setTolerance] = useState(40);
  const [colour, setColour] = useState("");

  const colourInvalid = colour.trim() !== "" && !HEX.test(colour.trim());

  return (
    <>
      <Field label="Method">
        <RadioRow
          name="method"
          value={method}
          onChange={setMethod}
          options={[
            {
              value: "auto",
              label: "Automatic",
              hint: "Finds the subject itself. Best for a photo on a busy background.",
            },
            {
              value: "colour",
              label: "By colour",
              hint: "Cuts one backdrop colour. Cleaner for a flat studio background.",
            },
          ]}
        />
      </Field>

      {method === "colour" && (
        <>
          <Field
            label="Tolerance"
            hint="How far a pixel can sit from the backdrop colour and still be cut."
          >
            <Slider
              ariaLabel="Colour tolerance"
              value={tolerance}
              min={0}
              max={255}
              onChange={setTolerance}
            />
          </Field>

          <Field
            label="Background colour"
            hint="Leave empty to take the colour from the edges of the picture."
          >
            <TextInput
              ariaLabel="Background colour as a hex value"
              value={colour}
              placeholder="#ffffff"
              onChange={setColour}
            />
          </Field>

          {colourInvalid && (
            <p className="mb-4 text-sm text-accent">
              Use a six-digit hex value, such as #ffffff.
            </p>
          )}
        </>
      )}

      <p className="mb-5 text-sm text-muted">
        The result is a PNG with a transparent background.
      </p>

      <SubmitButton
        label="Remove background"
        busy={busy}
        disabled={colourInvalid}
        onClick={() =>
          run({
            method,
            tolerance,
            background_colour:
              method === "colour" && colour.trim() ? colour.trim() : null,
          })
        }
      />
    </>
  );
}

export default function RemoveBackgroundPage() {
  return (
    <SingleFileTool
      title="Remove background"
      slug="remove-background"
      description="Cut the subject out onto transparency, automatically or by colour."
      endpoint="remove-background"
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
