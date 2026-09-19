export const S2S = {
  yellow: '#FFD720',
  yellowWarm: '#FBAE17',
  yellowDeep: '#E0A800',
  blue: '#2062D4',
  blueDark: '#134595',
  blueDeeper: '#0C2E63',
  paper: '#FCFDFF',
  paperShade: '#E8EFFB',
  white: '#FFFFFF',
  ink: '#000000',
  error: '#B00020',
} as const;

export const FONT_DISPLAY = 'Jost, sans-serif';
export const FONT_BODY = 'Figtree, sans-serif';

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function lerpColor(a: string, b: string, t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return `rgb(${Math.round(ar + (br - ar) * k)},${Math.round(ag + (bg - ag) * k)},${Math.round(ab + (bb - ab) * k)})`;
}
