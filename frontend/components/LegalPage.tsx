import type { ReactNode } from "react";

import Mast from "@/components/Mast";

/** Long-form text page: privacy policy, terms. */
export default function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <main data-domain="pdf" className="w-full">
      <Mast title={title} crumbs={[{ label: "Home", href: "/" }]}>
        <p>Last updated {updated}</p>
      </Mast>
      <div className="page-body">
        <article className="glass rise p-6 sm:p-12 [&>*:first-child]:mt-0 [&_a]:underline [&_h2]:mb-3 [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:mt-2 [&_li]:leading-relaxed [&_p]:mt-3 [&_p]:leading-relaxed [&_p]:text-foreground/85 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:text-foreground/85">
          {children}
        </article>
      </div>
    </main>
  );
}
