"use client";

import { useCallback, useRef, useState } from "react";

export type Region = { x: number; y: number; width: number; height: number };

type Props = {
  src: string;
  /** True pixel dimensions of the upload, which the region is expressed in. */
  sourceWidth: number;
  sourceHeight: number;
  value: Region;
  onChange: (region: Region) => void;
  /** Smallest selection the tool accepts, in source pixels. */
  minSize?: number;
};

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

type Drag =
  | { kind: "new"; originX: number; originY: number }
  | { kind: "move"; grabX: number; grabY: number; start: Region }
  | { kind: "resize"; handle: Handle; start: Region };

const HANDLES: { id: Handle; style: string; cursor: string }[] = [
  { id: "nw", style: "left-0 top-0 -translate-x-1/2 -translate-y-1/2", cursor: "nwse-resize" },
  { id: "n", style: "left-1/2 top-0 -translate-x-1/2 -translate-y-1/2", cursor: "ns-resize" },
  { id: "ne", style: "right-0 top-0 translate-x-1/2 -translate-y-1/2", cursor: "nesw-resize" },
  { id: "e", style: "right-0 top-1/2 translate-x-1/2 -translate-y-1/2", cursor: "ew-resize" },
  { id: "se", style: "right-0 bottom-0 translate-x-1/2 translate-y-1/2", cursor: "nwse-resize" },
  { id: "s", style: "left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2", cursor: "ns-resize" },
  { id: "sw", style: "left-0 bottom-0 -translate-x-1/2 translate-y-1/2", cursor: "nesw-resize" },
  { id: "w", style: "left-0 top-1/2 -translate-x-1/2 -translate-y-1/2", cursor: "ew-resize" },
];

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}

/**
 * Draw the region a tool should act on, directly on the picture.
 *
 * The selection is held in source pixels, not display pixels: the image is
 * shown fitted to the page, so a region measured on screen would be wrong for
 * every upload that is not exactly its displayed size. Every pointer position
 * is converted through the rendered box before it is stored.
 */
export default function ImageCropper({
  src,
  sourceWidth,
  sourceHeight,
  value,
  onChange,
  minSize = 1,
}: Props) {
  const frameRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState(false);

  /** Pointer position in source pixels, clamped to the picture. */
  const toSource = useCallback(
    (clientX: number, clientY: number) => {
      const box = frameRef.current?.getBoundingClientRect();
      if (!box || box.width === 0 || box.height === 0) return { x: 0, y: 0 };
      return {
        x: clamp(
          Math.round(((clientX - box.left) / box.width) * sourceWidth),
          0,
          sourceWidth,
        ),
        y: clamp(
          Math.round(((clientY - box.top) / box.height) * sourceHeight),
          0,
          sourceHeight,
        ),
      };
    },
    [sourceWidth, sourceHeight],
  );

  const commit = useCallback(
    (region: Region) => {
      const width = clamp(region.width, minSize, sourceWidth);
      const height = clamp(region.height, minSize, sourceHeight);
      onChange({
        x: clamp(region.x, 0, sourceWidth - width),
        y: clamp(region.y, 0, sourceHeight - height),
        width,
        height,
      });
    },
    [minSize, onChange, sourceWidth, sourceHeight],
  );

  function beginNew(event: React.PointerEvent) {
    const point = toSource(event.clientX, event.clientY);
    dragRef.current = { kind: "new", originX: point.x, originY: point.y };
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function beginMove(event: React.PointerEvent) {
    event.stopPropagation();
    const point = toSource(event.clientX, event.clientY);
    dragRef.current = {
      kind: "move",
      grabX: point.x - value.x,
      grabY: point.y - value.y,
      start: value,
    };
    setDragging(true);
    frameRef.current?.setPointerCapture(event.pointerId);
  }

  function beginResize(event: React.PointerEvent, handle: Handle) {
    event.stopPropagation();
    dragRef.current = { kind: "resize", handle, start: value };
    setDragging(true);
    frameRef.current?.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag) return;
    const point = toSource(event.clientX, event.clientY);

    if (drag.kind === "new") {
      commit({
        x: Math.min(drag.originX, point.x),
        y: Math.min(drag.originY, point.y),
        width: Math.abs(point.x - drag.originX),
        height: Math.abs(point.y - drag.originY),
      });
      return;
    }

    if (drag.kind === "move") {
      commit({
        x: point.x - drag.grabX,
        y: point.y - drag.grabY,
        width: drag.start.width,
        height: drag.start.height,
      });
      return;
    }

    // Resize: each handle owns the edges its name mentions. Working in edges
    // rather than width/height is what lets a drag past the far side flip the
    // box instead of jamming it at zero.
    const { handle, start } = drag;
    let left = start.x;
    let top = start.y;
    let right = start.x + start.width;
    let bottom = start.y + start.height;

    if (handle.includes("w")) left = point.x;
    if (handle.includes("e")) right = point.x;
    if (handle.includes("n")) top = point.y;
    if (handle.includes("s")) bottom = point.y;

    commit({
      x: Math.min(left, right),
      y: Math.min(top, bottom),
      width: Math.abs(right - left),
      height: Math.abs(bottom - top),
    });
  }

  function endDrag(event: React.PointerEvent) {
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  const percent = {
    left: `${(value.x / sourceWidth) * 100}%`,
    top: `${(value.y / sourceHeight) * 100}%`,
    width: `${(value.width / sourceWidth) * 100}%`,
    height: `${(value.height / sourceHeight) * 100}%`,
  };

  return (
    <div>
      <div className="flex justify-center">
        <div
          ref={frameRef}
          onPointerDown={beginNew}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="relative inline-block max-h-[420px] touch-none select-none overflow-hidden rounded-2xl shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.15)]"
          style={{ cursor: dragging ? "crosshair" : "crosshair" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- a local blob
              of the user's own upload, not a build-time asset. */}
          <img
            src={src}
            alt="Draw the region to act on"
            draggable={false}
            className="block max-h-[420px] w-auto select-none"
          />

          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-black/55"
            style={{
              clipPath: `polygon(0% 0%, 0% 100%, ${percent.left} 100%, ${percent.left} ${percent.top}, calc(${percent.left} + ${percent.width}) ${percent.top}, calc(${percent.left} + ${percent.width}) calc(${percent.top} + ${percent.height}), ${percent.left} calc(${percent.top} + ${percent.height}), ${percent.left} 100%, 100% 100%, 100% 0%)`,
            }}
          />

          <div
            onPointerDown={beginMove}
            className="absolute cursor-move shadow-[0_0_0_1px_rgb(255_255_255/0.9),0_0_0_2px_rgb(0_0_0/0.4)]"
            style={percent}
          >
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 border border-white/25"
              style={{
                backgroundImage:
                  "linear-gradient(to right, rgb(255 255 255 / 0.18) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / 0.18) 1px, transparent 1px)",
                backgroundSize: "33.333% 33.333%",
              }}
            />
            {HANDLES.map((handle) => (
              <span
                key={handle.id}
                role="presentation"
                onPointerDown={(event) => beginResize(event, handle.id)}
                style={{ cursor: handle.cursor }}
                className={`absolute h-3 w-3 rounded-full bg-white shadow-[0_1px_4px_rgb(0_0_0/0.7)] ${handle.style}`}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-2">
        {(
          [
            { key: "x", label: "X", max: sourceWidth - value.width },
            { key: "y", label: "Y", max: sourceHeight - value.height },
            { key: "width", label: "W", max: sourceWidth - value.x },
            { key: "height", label: "H", max: sourceHeight - value.y },
          ] as const
        ).map((field) => (
          <label key={field.key} className="block">
            <span className="mb-1 block text-center text-[10px] font-medium uppercase tracking-wider text-faint">
              {field.label}
            </span>
            <input
              type="number"
              inputMode="numeric"
              aria-label={`Region ${field.label}`}
              value={value[field.key]}
              min={field.key === "x" || field.key === "y" ? 0 : minSize}
              max={Math.max(field.max, 0)}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (Number.isNaN(next)) return;
                commit({ ...value, [field.key]: Math.round(next) });
              }}
              className="w-full rounded-xl bg-ink/[0.05] px-2 py-2 text-center font-mono text-sm tabular-nums text-foreground shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.14)] outline-none transition-all focus:bg-white/[0.08] focus:shadow-[inset_0_0_0_1px_rgb(var(--accent-rgb)/0.6)]"
            />
          </label>
        ))}
      </div>

      <div className="mt-2 flex items-center justify-between text-xs text-faint">
        <span>Drag on the picture to draw a region, or drag its edges.</span>
        <button
          type="button"
          onClick={() =>
            commit({ x: 0, y: 0, width: sourceWidth, height: sourceHeight })
          }
          className="shrink-0 whitespace-nowrap text-accent transition-opacity hover:opacity-75"
        >
          Select all
        </button>
      </div>
    </div>
  );
}
