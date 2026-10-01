import React, { useLayoutEffect, useRef } from 'react';

interface FitTextProps {
  children: React.ReactNode;
  className?: string;
  /** Smallest size, as a fraction of the CSS font size; below it the text is ellipsized. */
  minScale?: number;
}

/**
 * Single-line text that shrinks to fit its box. The font size from CSS (including
 * responsive classes) stays the maximum; it is only scaled down when the text
 * would overflow, which viewport breakpoints can't catch when the box itself is
 * narrow (e.g. a card squeezed next to the leaderboard).
 */
export const FitText: React.FC<FitTextProps> = ({ children, className = '', minScale = 0.45 }) => {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const fit = () => {
      el.style.fontSize = '';
      el.style.lineHeight = '';
      el.style.height = '';
      const available = el.clientWidth;
      const needed = el.scrollWidth;
      if (available <= 0 || needed <= available) return;
      // Pin the full-size height so the box (and a stretched sibling in the same
      // grid row) doesn't change height when the text shrinks; the matching line
      // height keeps the smaller text vertically centered.
      // Computed (untransformed) height: the plates are rotated, so a bounding
      // rect would be taller than the box.
      const height = getComputedStyle(el).height;
      el.style.height = height;
      el.style.lineHeight = height;
      const base = parseFloat(getComputedStyle(el).fontSize);
      // scrollWidth is rounded to whole pixels, so leave a small margin.
      const scale = (available / needed) * 0.96;
      el.style.fontSize = `${Math.max(base * minScale, base * scale)}px`;
    };

    fit();
    // Refit only on width changes: the refit itself changes the height.
    let lastWidth = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === lastWidth) return;
      lastWidth = el.clientWidth;
      fit();
    });
    observer.observe(el);
    // The display font may load after the first measurement and change the width.
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) fit();
    });
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [children, minScale]);

  return (
    <span ref={ref} className={`block min-w-0 whitespace-nowrap overflow-hidden text-ellipsis ${className}`}>
      {children}
    </span>
  );
};
