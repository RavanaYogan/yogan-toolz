import Link from "next/link";

import BrandMark from "@/components/BrandMark";
import HomeLink from "@/components/HomeLink";
import { AUTHOR, HOSTED, RETENTION_MINUTES, SITE_NAME } from "@/lib/site";
import { DOMAIN_META, LIVE_DOMAINS, PUBLIC_TOOLS } from "@/lib/tools";
import type { Domain } from "@/lib/tools";

const REPO = "https://github.com/RavanaYogan/yogan-toolz";

/** The tools people look for most, per column. The rest are one link away on the hub page. */
const COLUMNS: { domain: Domain; slugs: string[] }[] = [
  { domain: "pdf", slugs: ["compress-pdf", "merge-pdf", "split-pdf", "sign-pdf", "redact-pdf"] },
  { domain: "image", slugs: ["remove-background", "compress-image", "resize-image", "crop-image", "jpg-to-pdf"] },
  { domain: "video", slugs: ["trim-video", "compress-video", "video-to-gif", "convert-video", "merge-video"] },
];

export default function SiteFooter() {
  const others = LIVE_DOMAINS.filter((domain) => !COLUMNS.some((column) => column.domain === domain));

  return (
    <footer className="site-foot">
      <div className="wrap foot-top">
        <div className="foot-brand">
          <HomeLink className="foot-name">
            <BrandMark />
            {SITE_NAME}
          </HomeLink>
          <p>Free, open source tools for PDFs, images, video and audio. No watermark, no ads, no paid plan.</p>
          <p>
            {HOSTED
              ? `Files are private to your account and deleted after ${RETENTION_MINUTES} minutes.`
              : "Your files never leave this machine. Only the tools that take a link reach the internet."}
          </p>
        </div>

        {COLUMNS.map(({ domain, slugs }) => {
          const { title, href } = DOMAIN_META[domain];
          const tools = PUBLIC_TOOLS.filter((tool) => slugs.includes(tool.slug));
          return (
            <nav key={domain} aria-label={title}>
              <h2>{title}</h2>
              <ul>
                {tools.map((tool) => (
                  <li key={tool.slug}>
                    <Link href={`/${tool.slug}`}>{tool.title}</Link>
                  </li>
                ))}
                <li className="foot-all">
                  <Link href={href}>All {title}</Link>
                </li>
              </ul>
            </nav>
          );
        })}

        <nav aria-label="More">
          <h2>More</h2>
          <ul>
            {others.map((domain) => (
              <li key={domain}>
                <Link href={DOMAIN_META[domain].href}>{DOMAIN_META[domain].title}</Link>
              </li>
            ))}
            {HOSTED && (
              <>
                <li>
                  <Link href="/privacy">Privacy policy</Link>
                </li>
                <li>
                  <Link href="/terms">Terms of service</Link>
                </li>
              </>
            )}
            <li>
              <a href={REPO}>Source on GitHub</a>
            </li>
          </ul>
        </nav>
      </div>

      <div className="foot-line">
        <div className="wrap foot-base">
          <p>
            {SITE_NAME} (Yogan Tools), made by{" "}
            <a href={AUTHOR.url} rel="author">
              {AUTHOR.name} ({AUTHOR.alias})
            </a>
          </p>
          <p>{HOSTED ? "No ads, no tracking." : "No accounts, no telemetry."} MIT License.</p>
        </div>
      </div>
    </footer>
  );
}
