"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, SubmitButton, TextInput } from "@/components/ui";
import { runTool } from "@/lib/api";

export default function WatermarkPage() {
  const [text, setText] = useState("");
  const [opacity, setOpacity] = useState("15");
  const [rotation, setRotation] = useState("45");
  const [fontSize, setFontSize] = useState("48");

  return (
    <SingleFileTool
      title="Add watermark"
      slug="watermark-pdf"
      description="Stamp text across every page. Choose opacity, angle and size."
      endpoint="watermark"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <Field label="Watermark text">
            <TextInput ariaLabel="Watermark text" value={text} onChange={setText} placeholder="CONFIDENTIAL" />
          </Field>
          <Field label={`Opacity: ${opacity}%`}>
            <input type="range" min="1" max="100" value={opacity}
              onChange={(e) => setOpacity(e.target.value)}
              className="w-full accent-[var(--accent)]" aria-label="Opacity" />
          </Field>
          <Field label={`Rotation: ${rotation}°`}>
            <input type="range" min="-180" max="180" value={rotation}
              onChange={(e) => setRotation(e.target.value)}
              className="w-full accent-[var(--accent)]" aria-label="Rotation" />
          </Field>
          <Field label={`Font size: ${fontSize}`}>
            <input type="range" min="12" max="120" value={fontSize}
              onChange={(e) => setFontSize(e.target.value)}
              className="w-full accent-[var(--accent)]" aria-label="Font size" />
          </Field>
          <SubmitButton label="Add watermark" busy={busy} disabled={!text.trim()}
            onClick={() => run({
              text,
              opacity: Number(opacity) / 100,
              rotation: Number(rotation),
              font_size: Number(fontSize),
            })} />
        </>
      )}
    />
  );
}
