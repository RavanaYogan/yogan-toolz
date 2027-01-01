"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";

/**
 * The site's name as a link to the homepage. On the homepage itself the address does not change,
 * so Next would leave the visitor where they are: there it goes back to the top.
 */
export default function HomeLink({ onClick, ...rest }: Omit<ComponentProps<typeof Link>, "href">) {
  const pathname = usePathname();

  return (
    <Link
      {...rest}
      href="/"
      onClick={(event) => {
        onClick?.(event);
        if (pathname === "/") window.scrollTo({ top: 0, behavior: "instant" });
      }}
    />
  );
}
