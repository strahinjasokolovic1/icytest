import { S2S, lerpColor } from '../theme';

/** Floors at which the tower background reaches full black: +20% darker every 20 floors. */
export const DARK_FLOOR = 100;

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

type Deco = { x: number; y: number; size: number; kind: 'star' | 'bolt'; rot: number; parallax: number; phase: number };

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

const STAR_SRC = [`${base}decor/star.svg`];

let starImgs: HTMLImageElement[] = [];
let paperImg: HTMLImageElement | null = null;
let decos: Deco[] = [];

const WRAP = 900;

const BOLT_POINTS: ReadonlyArray<readonly [number, number]> = [
  [0.68, 0], [0.1, 0.56], [0.44, 0.56], [0.3, 1], [0.9, 0.4], [0.56, 0.4],
];

function drawBolt(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, rot: number): void {
  const w = size * 0.7;
  const trace = (ox: number, oy: number) => {
    ctx.beginPath();
    BOLT_POINTS.forEach(([px, py], i) => {
      const x = (px - 0.5) * w + ox;
      const y = (py - 0.5) * size + oy;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
  };
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  const off = Math.max(1.5, size * 0.09);
  trace(off, off);
  ctx.fillStyle = S2S.blueDark;
  ctx.fill();
  trace(0, 0);
  ctx.fillStyle = S2S.yellow;
  ctx.fill();
  ctx.restore();
}

export function initBackground(): void {
  if (decos.length) return;
  const load = (src: string) => {
    const img = new Image();
    img.src = src;
    return img;
  };
  starImgs = STAR_SRC.map(load);
  paperImg = load(`${base}decor/paper-texture.webp`);

  const rnd = mulberry32(2026);
  for (let i = 0; i < 15; i++) {
    const isBolt = i % 3 === 0;
    decos.push({
      x: 40 + rnd() * 400,
      y: rnd() * WRAP,
      size: isBolt ? 22 + rnd() * 10 : 14 + rnd() * 12,
      kind: isBolt ? 'bolt' : 'star',
      rot: (rnd() - 0.5) * 0.7,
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
      const img = starImgs[0];
      if (!isBolt && (!img || !img.complete || img.naturalWidth === 0)) continue;

      let y = (d.y - cameraY * d.parallax) % WRAP;
      if (y < 0) y += WRAP;
      y = y * (h / WRAP) * 1.0;
      if (y > h + 40) continue;

      const pulse = isBolt && !reducedMotion ? 0.7 + Math.sin(time * 0.004 + d.phase) * 0.3 : 1;
      ctx.save();
      ctx.globalAlpha = a * pulse;
      if (isBolt) {
        drawBolt(ctx, d.x, y, d.size, d.rot);
      } else {
        const aspect = img.naturalWidth / img.naturalHeight;
        const dw = d.size * (aspect > 1 ? 1 : aspect);
        const dh = dw / aspect;
        ctx.translate(d.x, y);
        ctx.rotate(d.rot);
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      }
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
  wallColor: string
): void {
  ctx.fillStyle = wallColor;
  ctx.fillRect(0, 0, wallThickness, h);
  ctx.fillRect(w - wallThickness, 0, wallThickness, h);

  // black inner edge, like the site's 3px outlines
  ctx.fillStyle = S2S.ink;
  ctx.fillRect(wallThickness - 3, 0, 3, h);
  ctx.fillRect(w - wallThickness, 0, 3, h);
}
