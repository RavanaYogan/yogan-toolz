import type { Metadata } from "next";
import Link from "next/link";

import Mast from "@/components/Mast";
import { DOMAIN_META, LIVE_DOMAINS } from "@/lib/tools";

export const metadata: Metadata = {
  title: "Page not found",
  description: "This page does not exist. Every tool can be reached from the homepage.",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <main className="w-full">
      <Mast title="This page does not exist">
        <p>The link may be old or mistyped. You can reach every tool from one of these pages.</p>
      </Mast>
      <div className="wrap flex flex-wrap gap-3 py-16">
        {LIVE_DOMAINS.map((domain) => (
          <Link key={domain} href={DOMAIN_META[domain].href} data-domain={domain} className="domain-pill">
            {DOMAIN_META[domain].title}
          </Link>
        ))}
      </div>
    </main>
  );
}
