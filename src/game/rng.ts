/**
 * Seeded pseudo-random generator (mulberry32). Same seed, same sequence, in every
 * JS engine: it only uses 32-bit integer operations. `Math.imul` is required instead
 * of `*` because JS numbers are doubles, and a plain 32x32-bit product does not fit
 * in a double's 53-bit mantissa, so the low bits would be lost.
 *
 * Gameplay randomness (platform layout) must come from this, never from Math.random,
 * or the server cannot replay a run.
 */
export type Rng = () => number;

export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fresh random seed, for runs that have none from the server (local dev play). */
export function randomSeed(): number {
  return Math.floor(Math.random() * 4294967296) >>> 0;
}
