"use client";

import * as React from "react";

/**
 * Tracks the content box of an element, so SVG charts can draw at 1:1 scale
 * (crisp text and strokes) instead of letterboxing a fixed viewBox.
 * Size is 0×0 until the first measurement, right after mount and before paint.
 */
export function useElementSize<T extends HTMLElement>() {
  const ref = React.useRef<T>(null);
  const [size, setSize] = React.useState({ width: 0, height: 0 });

  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = (width: number, height: number) =>
      setSize((prev) => {
        const next = { width: Math.round(width), height: Math.round(height) };
        return prev.width === next.width && prev.height === next.height ? prev : next;
      });
    measure(el.clientWidth, el.clientHeight);
    const observer = new ResizeObserver(([entry]) => measure(entry.contentRect.width, entry.contentRect.height));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return [ref, size] as const;
}
