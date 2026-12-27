import { useEffect, useRef, useState } from "react";

/**
 * Measures an element's rendered width with ResizeObserver.
 *
 * The host renders plugin CSS inside a scoped stylesheet; container queries can
 * be unreliable there, so structural layout (sidebar vs. stacked panels) is
 * driven by measured width instead of CSS `@container` variants.
 */
export function useElementWidth<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const next = element.getBoundingClientRect().width;
      setWidth((current) => (Math.abs(current - next) > 0.5 ? next : current));
    };
    update();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(update);
      observer.observe(element);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return { ref, width };
}
