"use client";

import { useEffect } from "react";

/**
 * A file dropped beside an upload box would replace the page with the file itself,
 * and lose what was being worked on. Here such a drop does nothing.
 */
export default function StrayDropGuard() {
  useEffect(() => {
    function ignore(event: DragEvent) {
      // An upload box has already taken it, or a file field takes it by itself.
      if (event.defaultPrevented || !event.dataTransfer?.types.includes("Files")) return;
      if (event.target instanceof HTMLInputElement && event.target.type === "file") return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "none";
    }
    window.addEventListener("dragover", ignore);
    window.addEventListener("drop", ignore);
    return () => {
      window.removeEventListener("dragover", ignore);
      window.removeEventListener("drop", ignore);
    };
  }, []);

  return null;
}
