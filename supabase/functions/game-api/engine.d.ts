// Types for engine.js (the bundled src/game/replay.ts). Keep in sync with replay.ts.
export declare const ENGINE_VERSION: number;

export interface RunResult {
  score: number;
  maxFloor: number;
  maxCombo: number;
  steps: number;
  diedAtStep: number | null;
}

export type VerifyResult =
  | { ok: true; result: RunResult }
  | { ok: false; reason: string; result?: RunResult };

export declare function verifyRun(args: {
  header: unknown;
  inputs: unknown;
  seed: number;
  elapsedMs: number;
  maxSteps: number;
}): VerifyResult;
