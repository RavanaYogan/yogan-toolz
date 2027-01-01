import { useEffect, useRef } from "react";

/**
 * For a message that replaces or joins a long form: scrolls to it when it lands outside the
 * screen, so the visitor sees what came of the button they pressed. `message` is what it says:
 * a new one is brought into view again.
 */
export function useBringIntoView<T extends HTMLElement>(message?: unknown) {
  const ref = useRef<T>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const { top } = element.getBoundingClientRect();
    if (top < 72 || top > window.innerHeight - 120) element.scrollIntoView({ block: "start" });
  }, [message]);

  return ref;
}
