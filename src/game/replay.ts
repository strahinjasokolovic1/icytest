/**
 * Run recording and replay. The client records one InputState per physics step;
 * the server replays the recording with this same engine code and takes the score
 * from the replay, never from the client. This module must stay free of browser
 * APIs: it is bundled into the game-api edge function (npm run build:engine).
 *
 * Format: a flat array of numbers [code, count, code, count, ...], run-length
 * encoded, where code packs one step's input:
 *   bit 0 left, bit 1 right, bit 2 jump, bit 3 autoJump, bits 4+ = tilt + TILT_STEPS
 * A held key or steady tilt is one pair, so a 5-minute run is usually a few KB.
 */
import { ENGINE_VERSION, FIXED_DT, TILT_STEPS } from './config';
import { GameWorld } from './engine';
import type { InputState } from './types';

/** What the server needs besides the inputs. `seed` must match the run token's. */
export interface RunHeader {
  v: number;
  seed: number;
  desktopStart: boolean;
}

export interface RunRecording {
  header: RunHeader;
  inputs: number[];
}

export interface RunResult {
  score: number;
  maxFloor: number;
  maxCombo: number;
  /** Steps in the recording. */
  steps: number;
  /** Index of the step on which the player died in the replay, or null if they never did. */
  diedAtStep: number | null;
}

const MAX_CODE = 15 | ((2 * TILT_STEPS) << 4);

export function encodeStep(input: InputState): number {
  return (
    (input.left ? 1 : 0) |
    (input.right ? 2 : 0) |
    (input.jump ? 4 : 0) |
    (input.autoJump ? 8 : 0) |
    ((input.tilt + TILT_STEPS) << 4)
  );
}

export function decodeStep(code: number): InputState {
  return {
    left: (code & 1) !== 0,
    right: (code & 2) !== 0,
    jump: (code & 4) !== 0,
    autoJump: (code & 8) !== 0,
    tilt: (code >> 4) - TILT_STEPS,
  };
}

/** Collects steps as they are played. Feed it the exact InputState given to world.step. */
export class InputRecorder {
  private pairs: number[] = [];
  private lastCode = -1;
  steps = 0;

  push(input: InputState) {
    const code = encodeStep(input);
    const n = this.pairs.length;
    if (code === this.lastCode && n > 0) {
      this.pairs[n - 1] += 1;
    } else {
      this.pairs.push(code, 1);
      this.lastCode = code;
    }
    this.steps += 1;
  }

  toArray(): number[] {
    return this.pairs.slice();
  }
}

/** `reason` is null when the inputs are well formed. */
export type InputCheck = { reason: string | null; steps: number };

/** Shape check before replaying anything: untrusted input from the network. */
export function checkInputs(inputs: unknown, maxSteps: number): InputCheck {
  if (!Array.isArray(inputs) || inputs.length === 0 || inputs.length % 2 !== 0) {
    return { reason: 'inputs_shape', steps: 0 };
  }
  if (inputs.length > 2 * maxSteps) return { reason: 'inputs_too_long', steps: 0 };
  let steps = 0;
  for (let i = 0; i < inputs.length; i += 2) {
    const code = inputs[i];
    const count = inputs[i + 1];
    if (!Number.isInteger(code) || code < 0 || code > MAX_CODE) {
      return { reason: 'inputs_code', steps: 0 };
    }
    if ((code >> 4) > 2 * TILT_STEPS) return { reason: 'inputs_code', steps: 0 };
    if (!Number.isInteger(count) || count < 1) return { reason: 'inputs_count', steps: 0 };
    steps += count;
    if (steps > maxSteps) return { reason: 'inputs_too_long', steps: 0 };
  }
  return { reason: null, steps };
}

/** Replays a recording with the real engine. Stops at the first death. */
export function simulateRun(header: RunHeader, inputs: number[]): RunResult {
  const world = new GameWorld('default');
  world.reset({ desktopStart: header.desktopStart, seed: header.seed });
  let step = 0;
  for (let i = 0; i < inputs.length; i += 2) {
    const input = decodeStep(inputs[i]);
    const count = inputs[i + 1];
    for (let k = 0; k < count; k++, step++) {
      const events = world.step(input);
      if (events.some((e) => e.type === 'death')) {
        return {
          score: world.score,
          maxFloor: world.maxFloorReached,
          maxCombo: world.maxCombo,
          steps: totalSteps(inputs),
          diedAtStep: step,
        };
      }
    }
  }
  return {
    score: world.score,
    maxFloor: world.maxFloorReached,
    maxCombo: world.maxCombo,
    steps: step,
    diedAtStep: null,
  };
}

function totalSteps(inputs: number[]) {
  let n = 0;
  for (let i = 1; i < inputs.length; i += 2) n += inputs[i];
  return n;
}

export const STEP_MS = FIXED_DT * 1000;

/**
 * Allowance for the gap between the server issuing the run token and the client's
 * first physics step being counted (clock reads on both sides). Steps can never run
 * faster than real time in the client (fixed 60 Hz accumulator), so a recording with
 * more steps than the elapsed time allows was not played live.
 */
export const TIME_SLACK_MS = 3000;

export type VerifyResult =
  | { ok: true; result: RunResult }
  | { ok: false; reason: string; result?: RunResult };

/**
 * The whole server-side judgement of a run. `seed` comes from the verified run
 * token, `elapsedMs` from the server clock (token issue to now).
 */
export function verifyRun(args: {
  header: unknown;
  inputs: unknown;
  seed: number;
  elapsedMs: number;
  maxSteps: number;
}): VerifyResult {
  const header = args.header as Partial<RunHeader> | null;
  if (!header || typeof header !== 'object') return { ok: false, reason: 'header_shape' };
  if (header.v !== ENGINE_VERSION) return { ok: false, reason: 'engine_version' };
  if (header.seed !== args.seed) return { ok: false, reason: 'seed_mismatch' };
  if (typeof header.desktopStart !== 'boolean') return { ok: false, reason: 'header_shape' };

  const check = checkInputs(args.inputs, args.maxSteps);
  if (check.reason !== null) return { ok: false, reason: check.reason };
  const inputs = args.inputs as number[];

  if (check.steps * STEP_MS > args.elapsedMs + TIME_SLACK_MS) {
    return { ok: false, reason: 'faster_than_real_time' };
  }

  const result = simulateRun(header as RunHeader, inputs);
  // Every real run ends on the step the player dies: the client stops recording there.
  if (result.diedAtStep === null) return { ok: false, reason: 'no_death', result };
  if (result.diedAtStep !== check.steps - 1) {
    // The real engine killed the player earlier than the recording ends: the run was
    // played on a modified game (e.g. jumping in mid-air, not dying).
    return { ok: false, reason: 'inputs_after_death', result };
  }
  return { ok: true, result };
}

export { ENGINE_VERSION };
