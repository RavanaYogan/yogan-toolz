"use client";

import { useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, SubmitButton, TextInput } from "@/components/ui";
import { runTool } from "@/lib/api";

type Format = "jpg" | "png" | "webp";
type Dpi = "72" | "150" | "300";

export default function PdfToJpgPage() {
  const [format, setFormat] = useState<Format>("jpg");
  const [dpi, setDpi] = useState<Dpi>("150");
  const [allPages, setAllPages] = useState<"all" | "some">("all");
  const [pages, setPages] = useState("");

  return (
    <SingleFileTool
      title="PDF to JPG"
      slug="pdf-to-jpg"
      description="Convert each PDF page into an image you can share or edit."
      endpoint="pdf-to-image"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <Field label="Image format">
            <RadioRow
              name="format"
              value={format}
              onChange={setFormat}
              options={[
                { value: "jpg", label: "JPG", hint: "Smallest files. Best for photos and scans." },
                { value: "png", label: "PNG", hint: "Lossless and sharper for text and line art." },
                { value: "webp", label: "WEBP", hint: "Smaller than JPG at similar quality." },
              ]}
            />
          </Field>

          <Field label="Resolution">
            <RadioRow
              name="dpi"
              value={dpi}
              onChange={setDpi}
              options={[
                { value: "72", label: "72 DPI", hint: "Screen size. Smallest output." },
                { value: "150", label: "150 DPI", hint: "Good for most uses." },
                { value: "300", label: "300 DPI", hint: "Print quality. Large files." },
              ]}
            />
          </Field>

          <Field label="Pages">
            <RadioRow
              name="scope"
              value={allPages}
              onChange={setAllPages}
              options={[
                { value: "all", label: "All pages" },
                { value: "some", label: "Selected pages" },
              ]}
            />
          </Field>

          {allPages === "some" && (
            <Field label="Which pages">
              <TextInput
                ariaLabel="Which pages"
                value={pages}
                onChange={setPages}
                placeholder="1-5, 8, 10-15"
              />
            </Field>
          )}

          <p className="mb-4 text-xs text-muted">
            More than one page comes back as a ZIP.
          </p>

          <SubmitButton
            label="Convert to images"
            busy={busy}
            disabled={allPages === "some" && !pages.trim()}
            onClick={() =>
              run({
                image_format: format,
                dpi: Number(dpi),
                pages: allPages === "some" ? pages : null,
              })
            }
          />
        </>
      )}
    />
  );
}
