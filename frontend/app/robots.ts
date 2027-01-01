import type { MetadataRoute } from "next";

import { absoluteUrl } from "@/lib/seo";

/**
 * Nothing is blocked. The sign-in and admin pages say noindex themselves, and a search engine
 * only sees that when it may open them: a blocked page can still be listed by its address.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
