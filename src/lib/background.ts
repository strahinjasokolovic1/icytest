import { S2S, lerpColor } from '../theme';

/** Floors at which the tower background reaches full black. */
export const DARK_FLOOR = 400;

const base = import.meta.env.BASE_URL;

type Stop = { t: number; top: string; bottom: string; wall: string };
const STOPS: Stop[] = [
  { t: 0, top: S2S.blue, bottom: '#1B55B8', wall: S2S.blueDark },
  { t: 0.5, top: S2S.blueDark, bottom: '#0F3A80', wall: S2S.blue },
  { t: 1, top: '#050508', bottom: '#000000', wall: S2S.blueDark },
];

function sample(t: number): { top: string; bottom: string; wall: string } {
  const k = Math.max(0, Math.min(1, t));
  for (let i = 0; i < STOPS.length - 1; i++) {
    const a = STOPS[i];
    const b = STOPS[i + 1];
    if (k <= b.t) {
      const u = (k - a.t) / (b.t - a.t);
      return {
        top: lerpColor(a.top, b.top, u),
        bottom: lerpColor(a.bottom, b.bottom, u),
        wall: lerpColor(a.wall, b.wall, u),
      };
    }
  }
  const last = STOPS[STOPS.length - 1];
  return { top: last.top, bottom: last.bottom, wall: last.wall };
}

type Deco = { x: number; y: number; size: number; kind: 'star' | 'bolt'; variant: number; parallax: number; phase: number };

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STAR_SRC = [1, 2, 3].map((n) => `${base}decor/star-0${n}.svg`);
const BOLT_SRC = [1, 2, 3, 4, 5].map((n) => `${base}decor/lightning-0${n}.svg`);

let starImgs: HTMLImageElement[] = [];
let boltImgs: HTMLImageElement[] = [];
let paperImg: HTMLImageElement | null = null;
let decos: Deco[] = [];

const WRAP = 900;

export function initBackground(): void {
  if (decos.length) return;
  const load = (src: string) => {
    const img = new Image();
    img.src = src;
    return img;
  };
  starImgs = STAR_SRC.map(load);
  boltImgs = BOLT_SRC.map(load);
  paperImg = load(`${base}decor/paper-texture.webp`);

  const rnd = mulberry32(2026);
  for (let i = 0; i < 60; i++) {
    const isBolt = i % 4 === 0;
    decos.push({
      x: 30 + rnd() * 420,
      y: rnd() * WRAP,
      size: isBolt ? 20 + rnd() * 22 : 8 + rnd() * 14,
      kind: isBolt ? 'bolt' : 'star',
      variant: Math.floor(rnd() * (isBolt ? 5 : 3)),
      parallax: 0.25 + rnd() * 0.35,
      phase: rnd() * Math.PI * 2,
    });
  }
}

export function altitude01(maxFloor: number): number {
  return Math.max(0, Math.min(1, maxFloor / DARK_FLOOR));
}

export type WallStyle = { color: string };

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cameraY: number,
  alt: number,
  time: number,
  reducedMotion: boolean
): WallStyle {
  const c = sample(alt);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, c.top);
  grad.addColorStop(1, c.bottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // paper texture fades out over the first third of the climb
  const paperAlpha = Math.max(0, 1 - alt * 3) * 0.35;
  if (paperAlpha > 0 && paperImg && paperImg.complete && paperImg.naturalWidth > 0) {
    ctx.save();
    ctx.globalAlpha = paperAlpha;
    ctx.globalCompositeOperation = 'soft-light';
    ctx.drawImage(paperImg, 0, 0, w, h);
    ctx.restore();
  }

  // stars + bolts emerge as it gets darker
  const decoAlpha = Math.max(0, Math.min(1, (alt - 0.15) / 0.5));
  if (decoAlpha > 0) {
    for (const d of decos) {
      const isBolt = d.kind === 'bolt';
      // bolts only appear from the second half
      const a = isBolt ? Math.max(0, Math.min(1, (alt - 0.45) / 0.4)) : decoAlpha;
      if (a <= 0) continue;
      const img = isBolt ? boltImgs[d.variant] : starImgs[d.variant];
      if (!img || !img.complete || img.naturalWidth === 0) continue;

      let y = (d.y - cameraY * d.parallax) % WRAP;
      if (y < 0) y += WRAP;
      y = y * (h / WRAP) * 1.0;
      if (y > h + 40) continue;

      const pulse = isBolt && !reducedMotion ? 0.65 + Math.sin(time * 0.004 + d.phase) * 0.35 : 1;
      const aspect = img.naturalWidth / img.naturalHeight;
      const dw = d.size * (aspect > 1 ? 1 : aspect);
      const dh = dw / aspect;
      ctx.save();
      ctx.globalAlpha = a * pulse;
      ctx.drawImage(img, d.x - dw / 2, y - dh / 2, dw, dh);
      ctx.restore();
    }
  }
  return { color: c.wall };
}

export function drawWalls(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  wallThickness: number,
  cameraY: number,
  wallColor: string
): void {
  ctx.fillStyle = wallColor;
  ctx.fillRect(0, 0, wallThickness, h);
  ctx.fillRect(w - wallThickness, 0, wallThickness, h);

  // black inner edge, like the site's 3px outlines
  ctx.fillStyle = S2S.ink;
  ctx.fillRect(wallThickness - 3, 0, 3, h);
  ctx.fillRect(w - wallThickness, 0, 3, h);

  // yellow teeth every 120 world px double as a floor counter
  const step = 120;
  const first = Math.floor(cameraY / step) * step;
  ctx.fillStyle = S2S.yellow;
  for (let wy = first; wy < cameraY + h + step; wy += step) {
    const y = wy - cameraY;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(wallThickness - 3, y + 8);
    ctx.lineTo(0, y + 16);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w, y);
    ctx.lineTo(w - wallThickness + 3, y + 8);
    ctx.lineTo(w, y + 16);
    ctx.closePath();
    ctx.fill();
  }
}
