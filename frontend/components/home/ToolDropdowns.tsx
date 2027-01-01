"use client";

import Link from "next/link";
import { useState } from "react";

import { DOMAIN_META, LIVE_DOMAINS, PUBLIC_TOOLS, toolsInDomain } from "@/lib/tools";
import type { Domain, Tool } from "@/lib/tools";

const COLOURS: Record<Domain, string> = {
  pdf: "#c62828",
  image: "#0b7350",
  video: "#2444c0",
  audio: "#a85b00",
  files: "#7a5a86",
  social: "#f0ac00",
};

const AVAILABLE = PUBLIC_TOOLS.filter((tool) => tool.available);

function ToolLinks({ tools }: { tools: Tool[] }) {
  return (
    <ul>
      {tools.map((tool) => (
        <li key={tool.slug}>
          <Link href={`/${tool.slug}`}>{tool.title}</Link>
        </li>
      ))}
    </ul>
  );
}

/** Every tool, folded into one dropdown per kind of file, with a search over all of them. */
export default function ToolDropdowns() {
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hits = AVAILABLE.filter((tool) => {
    const text = `${tool.title} ${tool.slug} ${tool.domain} ${tool.description}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });

  return (
    <section className="band hs-tools" aria-labelledby="hs-tools">
      <div className="wrap">
        <div className="hs-tools-head">
          <h2 id="hs-tools">All {AVAILABLE.length} tools</h2>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="What do you need to do?"
            aria-label="Search tools"
          />
        </div>

        {words.length > 0 && (
          <div className="hs-hits" role="status">
            {hits.length > 0 ? (
              <ToolLinks tools={hits} />
            ) : (
              <p>No tool matches that. Try a shorter word, such as “crop” or “mp3”.</p>
            )}
          </div>
        )}

        <div hidden={words.length > 0}>
          {LIVE_DOMAINS.map((domain) => {
            const tools = toolsInDomain(domain).filter((tool) => tool.available);
            const { label, title, href } = DOMAIN_META[domain];
            return (
              <details key={domain} className="fold" name="hs-tools" style={{ "--c": COLOURS[domain] } as React.CSSProperties}>
                <summary>
                  {label}
                  <span>
                    {tools.length} {tools.length === 1 ? "tool" : "tools"}
                  </span>
                </summary>
                <ToolLinks tools={tools} />
                <Link href={href} className="hs-hub">
                  Open the {title} page
                </Link>
              </details>
            );
          })}
        </div>
      </div>
    </section>
  );
}
