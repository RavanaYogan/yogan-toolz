import type { MetadataRoute } from "next";

import { absoluteUrl } from "@/lib/seo";
import { HOSTED } from "@/lib/site";
import { DOMAIN_META, LIVE_DOMAINS, PUBLIC_TOOLS } from "@/lib/tools";

/** Tools people search for most get crawled first. */
const TOP_TOOLS = new Set(["compress-pdf", "merge-pdf", "split-pdf", "pdf-to-jpg", "jpg-to-pdf", "watermark-pdf", "rotate-pdf"]);

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    { url: absoluteUrl("/"), lastModified, changeFrequency: "weekly", priority: 1 },
    ...LIVE_DOMAINS.map((domain) => ({
      url: absoluteUrl(DOMAIN_META[domain].href),
      lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.9,
    })),
    ...PUBLIC_TOOLS.filter((tool) => tool.available).map((tool) => ({
      url: absoluteUrl(`/${tool.slug}`),
      lastModified,
      changeFrequency: "monthly" as const,
      priority: TOP_TOOLS.has(tool.slug) ? 0.9 : 0.7,
    })),
    ...(HOSTED
      ? ["/privacy", "/terms"].map((path) => ({
          url: absoluteUrl(path),
          lastModified,
          changeFrequency: "yearly" as const,
          priority: 0.2,
        }))
      : []),
  ];
}
