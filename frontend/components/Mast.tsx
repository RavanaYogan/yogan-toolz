import Link from "next/link";
import type { ReactNode } from "react";

import type { DoodleIcon } from "@/components/Doodles";
import Ribbons from "@/components/Ribbons";

/** The coloured top of every page but the homepage: where you are, what this is, and its drawing on paper. */
export default function Mast({
  title,
  crumbs = [],
  icon: Icon,
  children,
}: {
  title: string;
  crumbs?: { label: string; href: string }[];
  icon?: DoodleIcon;
  children?: ReactNode;
}) {
  return (
    <div className="mast">
      <Ribbons />
      <div className="wrap mast-row">
        <div className="mast-words">
          {crumbs.length > 0 && (
            <nav aria-label="Breadcrumb" className="mast-crumbs">
              {crumbs.map(({ label, href }) => (
                <Link key={href} href={href}>
                  {label}
                </Link>
              ))}
            </nav>
          )}
          <h1>{title}</h1>
          {children}
        </div>
        {Icon && (
          <span className="mast-art" aria-hidden>
            <Icon size={124} strokeWidth={1.7} />
          </span>
        )}
      </div>
    </div>
  );
}
