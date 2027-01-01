"use client";

import Link from "next/link";
import { useState } from "react";
import type { DragEvent } from "react";

import { toolsForFile } from "@/lib/homeMatch";
import { PUBLIC_TOOLS } from "@/lib/tools";

function sizeLabel(bytes: number): string {
  return bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}

/** Drop any file and see the tools that fit it. The file is only looked at by name and type. */
export default function FileFinder() {
  const [file, setFile] = useState<{ name: string; type: string; size: number } | null>(null);
  const [over, setOver] = useState(false);
  const tools = file
    ? toolsForFile(file).flatMap((slug) => PUBLIC_TOOLS.find((tool) => tool.slug === slug && tool.available) ?? [])
    : [];

  function take(picked: File | undefined) {
    if (picked) setFile({ name: picked.name, type: picked.type, size: picked.size });
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    take(event.dataTransfer.files[0]);
  }

  return (
    <section className="hs-band hs-finder" aria-labelledby="hs-finder">
      <div className="hs-wrap">
        <div>
          <h2 id="hs-finder">Your turn. Which file is it?</h2>
          <p>
            Drop it here and we point you to the tools that fit. This step stays in your browser and uploads nothing. You
            add the file again inside the tool.
          </p>
        </div>
        <div
          className={over ? "hs-zone is-over" : "hs-zone"}
          onDragOver={(event) => {
            event.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={onDrop}
        >
          <strong>{file ? `${file.name}, ${sizeLabel(file.size)}` : "Drop a file here"}</strong>
          <label className="hs-btn">
            Choose a file
            <input type="file" className="sr-only" onChange={(event) => take(event.target.files?.[0])} />
          </label>
          <div className="hs-picks" aria-live="polite">
            {tools.map((tool) => (
              <Link key={tool.slug} href={`/${tool.slug}`}>
                {tool.title}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
