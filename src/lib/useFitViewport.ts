import { useEffect, useState } from 'react';

/** Reference size the whole UI is designed for on desktop screens. */
const DESIGN_W = 1000;
const DESIGN_H = 720;
/** Below this (or on touch devices) the layout is not scaled and stacks vertically. */
const MIN_W = 900;
const MIN_H = 560;

export type FitViewport = {
  /** true when the UI is scaled to fit a desktop-sized screen */
  scaled: boolean;
  scale: number;
  /** size of the virtual viewport in CSS px (pre-scale) */
  width: number;
  height: number;
};

function read(): FitViewport {
  if (typeof window === 'undefined') return { scaled: false, scale: 1, width: 1280, height: 720 };
  const w = window.innerWidth;
  const h = window.innerHeight;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  if (coarse || w < MIN_W || h < MIN_H) {
    return { scaled: false, scale: 1, width: w, height: h };
  }
  // Scale so the design box always fits, both when the screen is big and when the
  // browser is zoomed out (zoom-out only increases innerWidth/innerHeight).
  const scale = Math.min(w / DESIGN_W, h / DESIGN_H);
  return { scaled: true, scale, width: w / scale, height: h / scale };
}

export function useFitViewport(): FitViewport {
  const [fit, setFit] = useState<FitViewport>(read);

  useEffect(() => {
    const onResize = () => setFit(read());
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    onResize();
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  return fit;
}
