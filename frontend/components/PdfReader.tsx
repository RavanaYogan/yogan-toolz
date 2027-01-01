"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Minus, Plus, X } from "lucide-react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";

import UploadZone from "@/components/UploadZone";
import { openDocument } from "@/lib/pdfDocument";

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
/** Pages this far outside the viewport are rendered ahead, so scrolling stays smooth. */
const RENDER_MARGIN = "800px 0px";

type PageSize = { width: number; height: number };

/** One page: a placeholder of the right size that draws itself only while near the viewport. */
function PageView({
  doc,
  pageNumber,
  size,
  scale,
  onVisible,
}: {
  doc: PDFDocumentProxy;
  pageNumber: number;
  size: PageSize;
  scale: number;
  onVisible: (pageNumber: number) => void;
}) {
  const holderRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const holder = holderRef.current;
    if (!holder) return;
    const nearObserver = new IntersectionObserver(
      ([entry]) => setNear(entry.isIntersecting),
      { rootMargin: RENDER_MARGIN },
    );
    const centreObserver = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && onVisible(pageNumber),
      { rootMargin: "-50% 0px -50% 0px" },
    );
    nearObserver.observe(holder);
    centreObserver.observe(holder);
    return () => {
      nearObserver.disconnect();
      centreObserver.disconnect();
    };
  }, [onVisible, pageNumber]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!near) {
      // Free the bitmap of a page scrolled far away; a long PDF would otherwise hold them all.
      canvas.width = 0;
      canvas.height = 0;
      return;
    }
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;
    (async () => {
      const page = await doc.getPage(pageNumber);
      if (cancelled) return;
      const pixelRatio = window.devicePixelRatio || 1;
      const viewport = page.getViewport({ scale: scale * pixelRatio });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d");
      if (!context) return;
      renderTask = page.render({ canvas, canvasContext: context, viewport });
      try {
        await renderTask.promise;
      } catch {
        // Cancelled by a zoom change or by scrolling away: nothing to show.
      }
    })();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [doc, near, pageNumber, scale]);

  return (
    <div
      ref={holderRef}
      id={`page-${pageNumber}`}
      className="mx-auto mb-4 scroll-mt-24 bg-white shadow-[0_2px_12px_-4px_rgb(0_0_0/0.35)]"
      style={{ width: size.width * scale, height: size.height * scale }}
    >
      <canvas
        ref={canvasRef}
        aria-label={`Page ${pageNumber}`}
        style={{ width: size.width * scale, height: size.height * scale }}
      />
    </div>
  );
}

export default function PdfReader() {
  const [fileName, setFileName] = useState<string | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [sizes, setSizes] = useState<PageSize[]>([]);
  const [scale, setScale] = useState(1);
  const frameRef = useRef<HTMLDivElement>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const taskRef = useRef<PDFDocumentLoadingTask | null>(null);

  useEffect(() => () => void taskRef.current?.destroy(), []);

  async function handleFiles(selected: File[]) {
    setError(null);
    setBusy(true);
    try {
      const task = await openDocument(selected[0]);
      let opened: PDFDocumentProxy;
      try {
        opened = await task.promise;
      } catch (loadError) {
        void task.destroy();
        throw loadError;
      }
      const pageSizes: PageSize[] = [];
      for (let number = 1; number <= opened.numPages; number++) {
        const page = await opened.getPage(number);
        const { width, height } = page.getViewport({ scale: 1 });
        pageSizes.push({ width, height });
      }
      await taskRef.current?.destroy();
      taskRef.current = task;
      setDoc(opened);
      setSizes(pageSizes);
      // Start with the whole page in view, which on a phone means smaller than 100%.
      const room = frameRef.current?.clientWidth ?? Infinity;
      setScale(Math.min(1, room / Math.max(...pageSizes.map((size) => size.width))));
      setFileName(selected[0].name);
      setCurrentPage(1);
      setPageInput("1");
    } catch (openError) {
      const message = openError instanceof Error ? openError.message : "";
      setError(
        /password/i.test(message)
          ? "This PDF is password protected. Unlock it first, then open it here."
          : "This file could not be opened as a PDF.",
      );
    } finally {
      setBusy(false);
    }
  }

  const handleVisible = useCallback((pageNumber: number) => {
    setCurrentPage(pageNumber);
    setPageInput(String(pageNumber));
  }, []);

  function goToPage(value: string) {
    const target = Number(value);
    if (!doc || !Number.isInteger(target) || target < 1 || target > doc.numPages) {
      setPageInput(String(currentPage));
      return;
    }
    document.getElementById(`page-${target}`)?.scrollIntoView({ block: "start" });
  }

  function close() {
    void taskRef.current?.destroy();
    taskRef.current = null;
    setDoc(null);
    setSizes([]);
    setFileName(null);
  }

  const smaller = ZOOM_STEPS.findLast((step) => step < scale - 0.01);
  const larger = ZOOM_STEPS.find((step) => step > scale + 0.01);

  return (
    <div ref={frameRef}>
      {error && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-2xl bg-red-50 px-4 py-3.5 text-sm text-red-800 dark:bg-red-950 dark:text-red-200 shadow-[inset_0_0_0_1px_rgb(248_113_113/0.35)]"
        >
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
          {error}
        </div>
      )}

      {!doc ? (
        <UploadZone
          label={busy ? "Opening…" : "Open a PDF"}
          hint="The PDF opens in your browser and is never uploaded."
          disabled={busy}
          onFiles={handleFiles}
        />
      ) : (
        <div className="rise">
          {/* The bar rides on a fixed wrapper: .glass sets position: relative, which would cancel `fixed`. */}
          <div className="fixed inset-x-0 bottom-4 z-20 mx-auto w-[min(42rem,calc(100%-2rem))]">
            <div className="glass flex flex-wrap items-center gap-3 p-3 max-sm:justify-between">
              <p className="min-w-0 flex-1 truncate text-sm font-medium max-sm:hidden">{fileName}</p>
              <label className="flex items-center gap-1.5 text-sm text-muted">
                Page
                <input
                  aria-label="Page number"
                  inputMode="numeric"
                  value={pageInput}
                  onChange={(event) => setPageInput(event.target.value)}
                  onBlur={() => goToPage(pageInput)}
                  onKeyDown={(event) => event.key === "Enter" && goToPage(pageInput)}
                  className="w-12 rounded-lg bg-ink/[0.06] px-2 py-1 text-center text-foreground"
                />
                of {doc.numPages}
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Zoom out"
                  disabled={!smaller}
                  onClick={() => smaller && setScale(smaller)}
                  className="btn-ghost flex h-8 w-8 items-center justify-center disabled:opacity-40"
                >
                  <Minus size={14} aria-hidden />
                </button>
                <span className="w-12 text-center text-sm tabular-nums">{Math.round(scale * 100)}%</span>
                <button
                  type="button"
                  aria-label="Zoom in"
                  disabled={!larger}
                  onClick={() => larger && setScale(larger)}
                  className="btn-ghost flex h-8 w-8 items-center justify-center disabled:opacity-40"
                >
                  <Plus size={14} aria-hidden />
                </button>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Open a different PDF"
                title="Open a different PDF"
                className="btn-ghost flex h-8 w-8 items-center justify-center text-muted hover:text-foreground"
              >
                <X size={15} aria-hidden />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto pb-24">
            {sizes.map((size, index) => (
              <PageView
                key={`${fileName}-${index + 1}`}
                doc={doc}
                pageNumber={index + 1}
                size={size}
                scale={scale}
                onVisible={handleVisible}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
