"use client";

import { useRef, useState } from "react";
import type { PointerEvent } from "react";
import { X } from "lucide-react";

import PdfPageStage, { pageFraction } from "@/components/PdfPageStage";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, INPUT_CLASS, SubmitButton, Toggle } from "@/components/ui";
import { runTool } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

type Box = { page: number; x: number; y: number; width: number; height: number };
type Point = { x: number; y: number };

/** Boxes smaller than this, as a fraction of the page, are stray clicks. */
const MIN_BOX = 0.005;

function boxBetween(page: number, start: Point, end: Point): Box {
  return {
    page,
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  };
}

function splitTerms(text: string): string[] {
  return text
    .split(/\n/)
    .map((term) => term.trim())
    .filter(Boolean);
}

function RedactControls({
  file,
  sourceFile,
  busy,
  run,
}: {
  file: UploadedFile;
  sourceFile: File | null;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
}) {
  const [page, setPage] = useState(1);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [draft, setDraft] = useState<Box | null>(null);
  const [termsText, setTermsText] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const startRef = useRef<Point | null>(null);

  function begin(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    startRef.current = pageFraction(event, event.currentTarget);
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    if (!startRef.current) return;
    setDraft(boxBetween(page, startRef.current, pageFraction(event, event.currentTarget)));
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (!startRef.current) return;
    const box = boxBetween(page, startRef.current, pageFraction(event, event.currentTarget));
    startRef.current = null;
    setDraft(null);
    if (box.width > MIN_BOX && box.height > MIN_BOX) setBoxes((current) => [...current, box]);
  }

  const terms = splitTerms(termsText);
  const pageBoxes = boxes.filter((box) => box.page === page);

  return (
    <>
      {sourceFile && !file.encrypted && (
        <Field
          label="Draw boxes over what to hide"
          hint="Drag on the page. Click a box's cross to remove it."
        >
          <PdfPageStage
            file={sourceFile}
            pageNumber={page}
            onPageChange={setPage}
            handlers={{ onPointerDown: begin, onPointerMove: drag, onPointerUp: finish }}
            overlay={[...pageBoxes, ...(draft ? [draft] : [])].map((box, index) => (
              <div
                key={index}
                className="absolute bg-black/85"
                style={{
                  left: `${box.x * 100}%`,
                  top: `${box.y * 100}%`,
                  width: `${box.width * 100}%`,
                  height: `${box.height * 100}%`,
                }}
              >
                {box !== draft && (
                  <button
                    type="button"
                    aria-label="Remove this box"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => setBoxes((current) => current.filter((item) => item !== box))}
                    className="absolute -right-2.5 -top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white"
                  >
                    <X size={12} aria-hidden />
                  </button>
                )}
              </div>
            ))}
          />
          {boxes.length > 0 && (
            <p className="text-xs text-muted">
              {boxes.length} {boxes.length === 1 ? "box" : "boxes"} on{" "}
              {new Set(boxes.map((box) => box.page)).size} of {file.page_count} pages.
            </p>
          )}
        </Field>
      )}

      <Field
        label="Words to hide everywhere"
        hint="One word or phrase per line, such as a name, email or account number. Scans have no words to find: draw boxes on those."
      >
        <textarea
          value={termsText}
          onChange={(event) => setTermsText(event.target.value)}
          rows={3}
          aria-label="Words to hide"
          placeholder={"jane@example.com\nAccount 12345678"}
          className={`${INPUT_CLASS} resize-y`}
        />
      </Field>

      <Toggle
        checked={matchCase}
        label="Match capital letters exactly"
        onChange={setMatchCase}
      />

      <p className="mb-4 mt-4 text-xs text-muted">
        Redacted pages are rebuilt as pictures, so the hidden text is gone for good,
        not just covered. Those pages can no longer be searched or copied from.
      </p>

      <SubmitButton
        label="REDACT PDF"
        busy={busy}
        disabled={boxes.length === 0 && terms.length === 0}
        onClick={() => run({ boxes, terms, match_case: matchCase })}
      />
    </>
  );
}

export default function RedactPdfPage() {
  return (
    <SingleFileTool
      title="Redact PDF"
      slug="redact-pdf"
      description="Black out names, numbers and anything else for good, not just hide it under a box."
      endpoint="redact"
      onRun={runTool}
      controls={({ file, sourceFile, busy, run }) => (
        <RedactControls file={file} sourceFile={sourceFile} busy={busy} run={run} />
      )}
    />
  );
}
