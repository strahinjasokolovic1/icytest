import { GameApiError, submitScore } from './gameClient';

const STORAGE_KEY = 'icy_tower_pending_scores';
const MAX_ENTRIES = 20;

export interface PendingScore {
  id: string;
  userCode: string;
  runToken: string;
  score: number;
  maxFloor: number;
  maxCombo: number;
  ts: number;
}

export type PendingRun = Pick<PendingScore, 'userCode' | 'runToken' | 'score' | 'maxFloor' | 'maxCombo'>;

function isPendingScore(value: unknown): value is PendingScore {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.userCode === 'string' &&
    typeof v.runToken === 'string' &&
    typeof v.score === 'number' &&
    typeof v.maxFloor === 'number' &&
    typeof v.maxCombo === 'number' &&
    typeof v.ts === 'number'
  );
}

function readQueue(): PendingScore[] {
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
          const res = await submitScore(entry.userCode, entry.runToken, entry.score, entry.maxFloor, entry.maxCombo, []);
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
