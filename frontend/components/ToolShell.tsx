import type { ReactNode } from "react";

import AuthGate from "@/components/AuthGate";
import Mast from "@/components/Mast";
import { DOMAIN_META, TOOLS } from "@/lib/tools";

type Props = {
  title: string;
  description: string;
  /** Tool slug, used to pick the drawing and the colour of its kind of file. */
  slug?: string;
  /** False for tools that work in the browser alone, like PDF Reader: no sign-in needed. */
  requiresSignIn?: boolean;
  /** For admins only, for a page that is not a tool. Tools say so in lib/tools.ts. */
  adminOnly?: boolean;
  children: ReactNode;
};

export default function ToolShell({
  title,
  description,
  slug,
  requiresSignIn = true,
  adminOnly = false,
  children,
}: Props) {
  const tool = slug ? TOOLS.find((entry) => entry.slug === slug) : undefined;
  const hub = tool && DOMAIN_META[tool.domain];

  return (
    <main data-domain={tool?.domain ?? "pdf"} className="w-full">
      <Mast
        title={title}
        crumbs={[{ label: "Home", href: "/" }, ...(hub ? [{ label: hub.title, href: hub.href }] : [])]}
        icon={tool?.icon}
      >
        <p>{description}</p>
      </Mast>
      <div className="page-body">
        {requiresSignIn ? <AuthGate adminOnly={adminOnly || tool?.adminOnly}>{children}</AuthGate> : children}
      </div>
    </main>
  );
}
