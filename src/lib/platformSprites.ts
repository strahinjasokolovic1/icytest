import type { PlatformType } from '../game';
import { TILE_SIZE } from '../game';

type SpriteDef = {
  src: string;
  natW: number;
  natH: number;
  /** fixed left/right cap width in source px */
  cap: number;
  /** centered emblem width in source px (kept undistorted), 0 = none */
  emblem: number;
  /** source y where the walkable body top starts */
  bodyTop: number;
  /** source height of the walkable body (maps to TILE_SIZE) */
  bodyH: number;
};

const base = import.meta.env.BASE_URL;

const DEFS: Record<PlatformType, SpriteDef> = {
  normal: { src: `${base}tiles/normal.svg`, natW: 263, natH: 35, cap: 24, emblem: 30, bodyTop: 0, bodyH: 28 },
  spring: { src: `${base}tiles/spring.svg`, natW: 263, natH: 39, cap: 24, emblem: 46, bodyTop: 0, bodyH: 28 },
  vanishing: { src: `${base}tiles/vanishing.svg`, natW: 263, natH: 37, cap: 24, emblem: 0, bodyTop: 0, bodyH: 28 },
  rocket: { src: `${base}tiles/rocket.svg`, natW: 274, natH: 53, cap: 26, emblem: 52, bodyTop: 9, bodyH: 34 },
};

const RASTER = 3;

type Sprite = { def: SpriteDef; img: HTMLImageElement; raster: HTMLCanvasElement | null };
const sprites = {} as Record<PlatformType, Sprite>;

function ensureRaster(s: Sprite): HTMLCanvasElement | null {
  if (s.raster) return s.raster;
  if (!s.img.complete || s.img.naturalWidth === 0) return null;
  const c = document.createElement('canvas');
  c.width = s.def.natW * RASTER;
  c.height = s.def.natH * RASTER;
  const cx = c.getContext('2d');
  if (!cx) return null;
  cx.drawImage(s.img, 0, 0, c.width, c.height);
  s.raster = c;
  return c;
}

export function preloadPlatformSprites(): void {
  (Object.keys(DEFS) as PlatformType[]).forEach((type) => {
    if (sprites[type]) return;
    const img = new Image();
    img.src = DEFS[type].src;
    sprites[type] = { def: DEFS[type], img, raster: null };
  });
}

/**
 * Draws a platform as cap | filler | emblem | filler | cap so the art is never
 * squashed. Height scale maps the sprite body onto the collision height.
 * Returns false when the sprite is not ready yet (caller draws a fallback).
 */
export function drawPlatform(
  ctx: CanvasRenderingContext2D,
  type: PlatformType,
  x: number,
  y: number,
  width: number
): boolean {
  const s = sprites[type];
  if (!s) return false;
  const src = ensureRaster(s);
  if (!src) return false;

  const d = s.def;
  const k = TILE_SIZE / d.bodyH;
  const dh = d.natH * k;
  const dy = Math.round(y - d.bodyTop * k);
  const capW = d.cap * k;
  const emb = d.emblem * k;

  const sx = (v: number) => Math.round(v * RASTER);
  const fullH = sx(d.natH);
  const x0 = Math.round(x);
  const x1 = Math.round(x + width);

  // Destination edges are snapped to whole pixels so neighbouring slices share
  // an exact boundary (no antialiased seams). Source edges are whole raster px.
  const slice = (srcL: number, srcR: number, dstL: number, dstR: number) => {
    const dw = dstR - dstL;
    if (dw <= 0) return;
    ctx.drawImage(src, sx(srcL), 0, sx(srcR) - sx(srcL), fullH, dstL, dy, dw, dh);
  };

  // Narrow platform: shrink caps + emblem horizontally together so the emblem never disappears.
  const need = capW * 2 + emb;
  const f = d.emblem > 0 && width < need ? width / need : 1;
  const capPx = Math.round(capW * f);
  slice(0, d.cap, x0, x0 + capPx);
  slice(d.natW - d.cap, d.natW, x1 - capPx, x1);

  const midL = x0 + capPx;
  const midR = x1 - capPx;
  if (midR <= midL) return true;

  if (d.emblem > 0) {
    const embPx = Math.min(Math.round(emb * f), midR - midL);
    const eL = Math.round((midL + midR) / 2 - embPx / 2);
    const eR = eL + embPx;
    const eStart = d.natW / 2 - d.emblem / 2;
    slice(d.cap, eStart, midL, eL);
    slice(eStart, eStart + d.emblem, eL, eR);
    slice(eStart + d.emblem, d.natW - d.cap, eR, midR);
  } else {
    slice(d.cap, d.natW - d.cap, midL, midR);
  }
  return true;
}
