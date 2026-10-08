import { GameApiError, submitScore, type ClaimedResult } from './gameClient';
import type { RunRecording } from '../game';

// v2: entries carry the input recording (a few KB each) instead of bare numbers.
// Editing one is harmless: the server replays the inputs and computes the score itself.
const STORAGE_KEY = 'icy_tower_pending_runs_v2';
const LEGACY_STORAGE_KEY = 'icy_tower_pending_scores';
const MAX_ENTRIES = 5;

export interface PendingScore {
  id: string;
  userCode: string;
  runToken: string;
  recording: RunRecording;
  claimed: ClaimedResult;
  ts: number;
}

export type PendingRun = Pick<PendingScore, 'userCode' | 'runToken' | 'recording' | 'claimed'>;

function isPendingScore(value: unknown): value is PendingScore {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  const recording = v.recording as Record<string, unknown> | null | undefined;
  const claimed = v.claimed as Record<string, unknown> | null | undefined;
  return (
    typeof v.id === 'string' &&
    typeof v.userCode === 'string' &&
    typeof v.runToken === 'string' &&
    !!recording &&
    typeof recording.header === 'object' &&
    Array.isArray(recording.inputs) &&
    !!claimed &&
    typeof claimed.score === 'number' &&
    typeof claimed.maxFloor === 'number' &&
    typeof claimed.maxCombo === 'number' &&
    typeof v.ts === 'number'
  );
}

function readQueue(): PendingScore[] {
  try {
    // Old-format entries (bare numbers) can no longer be submitted; drop them.
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Storage unavailable.
  }
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isPendingScore) : [];
  } catch {
    return [];
  }
}

function writeQueue(queue: PendingScore[]) {
  try {
    if (queue.length === 0) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(queue.slice(-MAX_ENTRIES)));
  } catch {
    // Storage unavailable (private mode / quota); nothing else we can do.
  }
}

/** Keeps a run that could not be delivered so it can be resent later. Returns its id. */
export function queuePendingScore(run: PendingRun): string {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  writeQueue([...readQueue(), { ...run, id, ts: Date.now() }]);
  return id;
}

export function removePendingScore(id: string) {
  writeQueue(readQueue().filter((entry) => entry.id !== id));
}

let flushing: Promise<number> | null = null;

/**
 * Resends queued runs, oldest first. An entry is dropped once the server accepted it
 * or rejected it definitively (4xx); network errors and 5xx keep it for the next attempt.
 * Resolves with the number of runs the server accepted.
 */
export function flushPendingScores(): Promise<number> {
  if (!flushing) {
    flushing = (async () => {
      let accepted = 0;
      for (const entry of readQueue()) {
        try {
          const res = await submitScore(entry.userCode, entry.runToken, entry.recording, entry.claimed, []);
          if (res.success) {
            removePendingScore(entry.id);
            accepted += 1;
          }
        } catch (err) {
          if (err instanceof GameApiError && !err.retryable) {
            removePendingScore(entry.id);
          } else {
            // Still offline or server down; keep the rest queued for later.
            break;
          }
        }
      }
      return accepted;
    })().finally(() => {
      flushing = null;
    });
  }
  return flushing;
}
