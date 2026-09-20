import { getSupabase } from './supabaseClient';
import type { LeaderboardEntry, ScoreResponse, User } from '../types';

export class GameApiError extends Error {
  /** HTTP status of the response, or 0 when no response arrived (network failure). */
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'GameApiError';
    this.status = status;
  }

  /** Network failure or 5xx: the same request may succeed later. 4xx is a definitive rejection. */
  get retryable() {
    return this.status === 0 || this.status >= 500;
  }
}

async function invokeGameApi<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await getSupabase().functions.invoke('game-api', {
    body: { action, ...payload },
  });

  if (error) {
    const response = (error as { context?: unknown }).context;
    if (response instanceof Response) {
      let serverMessage = '';
      try {
        serverMessage = ((await response.json()) as { error?: string }).error ?? '';
      } catch {
        // Body was not JSON; fall back to the client error message.
      }
      throw new GameApiError(
        serverMessage || error.message || 'Greška pri pozivu servera.',
        response.status
      );
    }
    throw new GameApiError(error.message || 'Greška pri pozivu servera.', 0);
  }

  return data as T;
}

export async function loginWithCode(
  userCode: string
): Promise<{ user: User; rank: number; needsProfile?: boolean }> {
  return invokeGameApi('login', { userCode });
}

export async function fetchUserByCode(userCode: string): Promise<{ user: User; rank: number }> {
  return invokeGameApi('user', { userCode });
}

export async function updateProfile(
  userCode: string,
  username: string,
  avatar: string
): Promise<{ user: User; rank?: number }> {
  return invokeGameApi('update-profile', { userCode, username, avatar });
}

const SUBMIT_RETRY_DELAYS_MS = [400, 1200];

/**
 * Sends a finished run. Network errors and 5xx are retried with backoff;
 * a 4xx rejection is thrown immediately since repeating it cannot help.
 */
export async function submitScore(
  userCode: string,
  score: number,
  maxFloor: number,
  maxCombo: number,
  retryDelaysMs: readonly number[] = SUBMIT_RETRY_DELAYS_MS
): Promise<ScoreResponse> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await invokeGameApi<ScoreResponse>('submit-score', {
        userCode,
        score,
        maxFloor,
        maxCombo,
      });
    } catch (err) {
      const retryable = err instanceof GameApiError && err.retryable;
      if (!retryable || attempt >= retryDelaysMs.length) throw err;
      await new Promise((resolve) => setTimeout(resolve, retryDelaysMs[attempt]));
    }
  }
}

export async function fetchLeaderboard(): Promise<{ leaderboard: LeaderboardEntry[]; totalPlayers: number }> {
  return invokeGameApi('leaderboard');
}
