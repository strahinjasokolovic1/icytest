import { GAME } from './config';
import type { ComboState } from './types';

export function emptyCombo(): ComboState {
  return {
    count: 0,
    best: 0,
    timer: 0,
    timeout: GAME.COMBO.timeout,
  };
}

export function tickCombo(combo: ComboState, dt: number): boolean {
  if (combo.count <= 0) {
    combo.timer = 0;
    return false;
  }

  combo.timer -= dt;
  if (combo.timer > 0) return false;

  combo.count = 0;
  combo.timer = 0;
  return true;
}

export function applyWallHitCombo(combo: ComboState) {
  combo.count += 1;
  combo.timer = GAME.COMBO.timeout;
  combo.timeout = GAME.COMBO.timeout;
  if (combo.count > combo.best) {
    combo.best = combo.count;
  }
  return {
    count: combo.count,
    score: combo.count * GAME.COMBO.scoreMultiplier,
  };
}

// Repeat hit on the same wall: combo stays as is and the timer keeps running.
export function applyRepeatWallHit(combo: ComboState) {
  return { count: combo.count, score: 0 };
}

export function resetCombo(combo: ComboState) {
  combo.count = 0;
  combo.timer = 0;
}

export function comboGaugeValue(combo: ComboState) {
  if (combo.count <= 0 || combo.timeout <= 0) return 0;
  return Math.max(0, Math.min(100, (combo.timer / combo.timeout) * 100));
}
