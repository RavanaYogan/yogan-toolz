"use client";

import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { X } from "lucide-react";

import PdfPageStage, { pageFraction } from "@/components/PdfPageStage";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, RadioRow, Slider, SubmitButton, TextInput } from "@/components/ui";
import { ApiError, IMAGE_ACCEPT, runTool, uploadFile } from "@/lib/api";
import type { UploadedFile } from "@/lib/api";

type Mode = "draw" | "type" | "upload";
type Placement = { page: number; x: number; y: number; width: number };
type Signature = { blob: Blob; url: string; aspect: number };

const PAD_WIDTH = 900;
const PAD_HEIGHT = 300;
const INK = "#0f172a";

/** Crops a canvas to the ink on it, so the placed signature has no empty margin. */
function trimmedBlob(canvas: HTMLCanvasElement): Promise<Signature | null> {
  const context = canvas.getContext("2d");
  if (!context) return Promise.resolve(null);
  const { width, height } = canvas;
  const pixels = context.getImageData(0, 0, width, height).data;
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      if (pixels[(row * width + column) * 4 + 3] > 0) {
        left = Math.min(left, column);
        right = Math.max(right, column);
        top = Math.min(top, row);
        bottom = Math.max(bottom, row);
      }
    }
  }
  if (right < 0) return Promise.resolve(null);
  const margin = 6;
  const cropLeft = Math.max(0, left - margin);
  const cropTop = Math.max(0, top - margin);
  const cropWidth = Math.min(width, right + margin) - cropLeft;
  const cropHeight = Math.min(height, bottom + margin) - cropTop;
  const cropped = document.createElement("canvas");
  cropped.width = cropWidth;
  cropped.height = cropHeight;
  cropped.getContext("2d")?.drawImage(canvas, cropLeft, cropTop, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);
  return new Promise((resolve) =>
    cropped.toBlob((blob) =>
      resolve(blob ? { blob, url: URL.createObjectURL(blob), aspect: cropHeight / cropWidth } : null),
    ),
  );
}

function imageAspect(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image.naturalHeight / image.naturalWidth);
    image.onerror = reject;
    image.src = url;
  });
}

function DrawPad({ onChange }: { onChange: (signature: Signature | null) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastRef = useRef<{ x: number; y: number } | null>(null);

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * PAD_WIDTH,
      y: ((event.clientY - box.top) / box.height) * PAD_HEIGHT,
    };
  }

  function stroke(event: PointerEvent<HTMLCanvasElement>) {
    const context = canvasRef.current?.getContext("2d");
    if (!context || !lastRef.current) return;
    const next = point(event);
    context.strokeStyle = INK;
    context.lineWidth = 5;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(lastRef.current.x, lastRef.current.y);
    context.lineTo(next.x, next.y);
    context.stroke();
    lastRef.current = next;
  }

  async function end() {
    if (!lastRef.current || !canvasRef.current) return;
    lastRef.current = null;
    onChange(await trimmedBlob(canvasRef.current));
  }

  function clear() {
    const canvas = canvasRef.current;
    canvas?.getContext("2d")?.clearRect(0, 0, PAD_WIDTH, PAD_HEIGHT);
    onChange(null);
  }

  return (
    <div>
      <canvas
        ref={canvasRef}
        width={PAD_WIDTH}
        height={PAD_HEIGHT}
        aria-label="Signature pad: draw your signature here"
        className="w-full touch-none rounded-2xl bg-white shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.18)]"
        style={{ aspectRatio: `${PAD_WIDTH} / ${PAD_HEIGHT}`, cursor: "crosshair" }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          lastRef.current = point(event);
          stroke(event);
        }}
        onPointerMove={stroke}
        onPointerUp={end}
        onPointerCancel={end}
      />
      <button type="button" onClick={clear} className="btn-ghost mt-2 px-3 py-1.5 text-sm">
        Clear
      </button>
    </div>
  );
}

function TypePad({ onChange }: { onChange: (signature: Signature | null) => void }) {
  const [name, setName] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!name.trim()) {
        onChange(null);
        return;
      }
      const family =
        getComputedStyle(document.documentElement).getPropertyValue("--font-caveat").trim() || "cursive";
      const font = `700 120px ${family}`;
      await document.fonts.load(font, name);
      const canvas = document.createElement("canvas");
      canvas.width = 1600;
      canvas.height = 240;
      const context = canvas.getContext("2d");
      if (!context || cancelled) return;
      context.font = font;
      context.fillStyle = INK;
      context.textBaseline = "middle";
      context.fillText(name, 20, 120, 1560);
      const signature = await trimmedBlob(canvas);
      if (!cancelled) onChange(signature);
    })();
    return () => {
      cancelled = true;
    };
  }, [name, onChange]);

  return (
    <TextInput value={name} onChange={setName} ariaLabel="Your name" placeholder="Type your name" />
  );
}

function SignControls({
  sourceFile,
  busy,
  run,
}: {
  file: UploadedFile;
  sourceFile: File | null;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
}) {
  const [mode, setMode] = useState<Mode>("draw");
  const [signature, setSignature] = useState<Signature | null>(null);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [size, setSize] = useState(25);
  const [placements, setPlacements] = useState<Placement[]>([]);
  const [moving, setMoving] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (signature) URL.revokeObjectURL(signature.url);
    },
    [signature],
  );

  function chooseMode(next: Mode) {
    setMode(next);
    setSignature(null);
  }

  async function pickImage(picked: File | undefined) {
    if (!picked) return;
    const url = URL.createObjectURL(picked);
    try {
      setSignature({ blob: picked, url, aspect: await imageAspect(url) });
    } catch {
      URL.revokeObjectURL(url);
      setError("That picture could not be opened. Try a PNG or JPG.");
    }
  }

  const width = size / 100;
  const aspect = signature?.aspect ?? 0.33;

  function placeAt(event: PointerEvent<HTMLDivElement>) {
    if (!signature) return;
    const spot = pageFraction(event, event.currentTarget);
    const box = {
      page,
      x: Math.min(1 - width, Math.max(0, spot.x - width / 2)),
      y: Math.max(0, spot.y - (width * aspect) / 2),
      width,
    };
    if (moving !== null) {
      setPlacements((current) => current.map((item, index) => (index === moving ? { ...box, width: item.width } : item)));
      return;
    }
    setPlacements((current) => [...current, box]);
  }

  function everyPage() {
    // Every other page gets a copy of this page's signatures, replacing what it had.
    const onThisPage = placements.filter((placement) => placement.page === page);
    const copies = Array.from({ length: pageCount }, (_, index) => index + 1)
      .filter((number) => number !== page)
      .flatMap((number) => onThisPage.map((placement) => ({ ...placement, page: number })));
    setPlacements([...onThisPage, ...copies]);
  }

  async function sign() {
    if (!signature) return;
    setError(null);
    setUploading(true);
    try {
      const uploaded = await uploadFile(
        new File([signature.blob], "signature.png", { type: signature.blob.type || "image/png" }),
        "image",
      );
      run({ signature_id: uploaded.file_id, placements });
    } catch (uploadError) {
      setError(uploadError instanceof ApiError ? uploadError.message : "The signature could not be uploaded.");
    } finally {
      setUploading(false);
    }
  }

  const onThisPage = placements
    .map((placement, index) => ({ placement, index }))
    .filter(({ placement }) => placement.page === page);

  return (
    <>
      <Field label="Your signature">
        <RadioRow
          name="signature-mode"
          value={mode}
          onChange={chooseMode}
          options={[
            { value: "draw", label: "Draw it", hint: "With a mouse, finger or pen." },
            { value: "type", label: "Type it", hint: "Your name in handwriting style." },
            { value: "upload", label: "Upload a picture", hint: "A photo or scan of your signature, ideally a transparent PNG." },
          ]}
        />
      </Field>

      <div className="mb-6">
        {mode === "draw" && <DrawPad onChange={setSignature} />}
        {mode === "type" && <TypePad onChange={setSignature} />}
        {mode === "upload" && (
          <input
            type="file"
            accept={IMAGE_ACCEPT}
            aria-label="Signature picture"
            onChange={(event) => void pickImage(event.target.files?.[0])}
            className="block w-full text-sm"
          />
        )}
      </div>

      {sourceFile && (
        <Field
          label="Place it on the page"
          hint={
            signature
              ? moving !== null
                ? "Click where this signature should go."
                : "Click the page to place your signature. Click a placed one to move it."
              : "Make your signature above first."
          }
        >
          <PdfPageStage
            file={sourceFile}
            pageNumber={page}
            onPageChange={setPage}
            onPageCount={setPageCount}
            cursor={signature ? "copy" : "not-allowed"}
            handlers={{
              onPointerUp: (event) => {
                placeAt(event);
                setMoving(null);
              },
            }}
            overlay={
              signature &&
              onThisPage.map(({ placement, index }) => (
                <div
                  key={index}
                  className={`absolute ${moving === index ? "outline-2 outline-dashed outline-sky-500" : "outline-1 outline-dashed outline-slate-400"}`}
                  style={{
                    left: `${placement.x * 100}%`,
                    top: `${placement.y * 100}%`,
                    width: `${placement.width * 100}%`,
                  }}
                  onPointerUp={(event) => {
                    event.stopPropagation();
                    setMoving(moving === index ? null : index);
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local blob of the user's signature. */}
                  <img src={signature.url} alt="" className="pointer-events-none block w-full" />
                  <button
                    type="button"
                    aria-label="Remove this signature"
                    onPointerUp={(event) => {
                      event.stopPropagation();
                      setMoving(null);
                      setPlacements((current) => current.filter((_, item) => item !== index));
                    }}
                    className="absolute -right-2.5 -top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white"
                  >
                    <X size={12} aria-hidden />
                  </button>
                </div>
              ))
            }
          />
        </Field>
      )}

      <Field label="Signature size" hint="Width of new signatures, as a share of the page width.">
        <Slider value={size} min={8} max={60} suffix="%" ariaLabel="Signature size" onChange={setSize} />
      </Field>

      {pageCount > 1 && onThisPage.length > 0 && (
        <button type="button" onClick={everyPage} className="btn-ghost mb-6 px-4 py-2 text-sm">
          Put this page&apos;s signature on every page
        </button>
      )}

      {error && <p className="mb-4 text-sm text-red-700 dark:text-red-300">{error}</p>}
      {placements.length > 0 && (
        <p className="mb-4 text-xs text-muted">
          {placements.length} {placements.length === 1 ? "signature" : "signatures"} on{" "}
          {new Set(placements.map((placement) => placement.page)).size}{" "}
          {new Set(placements.map((placement) => placement.page)).size === 1 ? "page" : "pages"}.
        </p>
      )}

      <SubmitButton
        label="Sign PDF"
        busy={busy || uploading}
        disabled={!signature || placements.length === 0}
        onClick={() => void sign()}
      />
    </>
  );
}

export default function SignPdfPage() {
  return (
    <SingleFileTool
      title="Sign PDF"
      slug="sign-pdf"
      description="Draw, type or upload your signature and place it anywhere on the PDF."
      endpoint="sign-pdf"
      onRun={runTool}
      controls={({ file, sourceFile, busy, run }) => (
        <SignControls file={file} sourceFile={sourceFile} busy={busy} run={run} />
      )}
    />
  );
}
