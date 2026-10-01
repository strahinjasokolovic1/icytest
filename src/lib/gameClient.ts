import { getSupabase } from './supabaseClient';
import { getSessionToken, setSessionToken } from './session';
import type { LeaderboardEntry, ScoreResponse, User } from '../types';

export class GameApiError extends Error {
  /** HTTP status of the response, or 0 when no response arrived (network failure). */
  readonly status: number;
  /** Server-provided retry delay (ms) from a 429's Retry-After header, when present. */
  readonly retryAfterMs?: number;

  constructor(message: string, status: number, retryAfterMs?: number) {
    super(message);
    this.name = 'GameApiError';
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }

  /** Network failure, 429, or 5xx: the same request may succeed later. Other 4xx is a definitive rejection. */
  get retryable() {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

// Poruke biblioteke (npr. "Failed to send a request to the Edge Function") su na
// engleskom i ne kažu igraču šta da uradi, pa se ne prikazuju direktno.
const OFFLINE_MESSAGE = 'Nema internet konekcije. Proverite vezu i pokušajte ponovo.';
const UNREACHABLE_MESSAGE = 'Server trenutno nije dostupan. Pokušajte ponovo za par trenutaka.';
const SERVER_ERROR_MESSAGE = 'Greška pri pozivu servera. Pokušajte ponovo.';

const networkErrorMessage = () =>
  typeof navigator !== 'undefined' && navigator.onLine === false
    ? OFFLINE_MESSAGE
    : UNREACHABLE_MESSAGE;

/**
 * `withSession` attaches the stored session token; the raw access code is never
 * sent on these calls. When there is no token yet, or the server answers 401
 * (expired/invalid token), the client logs in again with the saved code to get a
 * fresh token and retries once. The code itself only ever goes to `login`.
 */
async function invokeGameApi<T>(
  action: string,
  payload: Record<string, unknown> = {},
  withSession = false,
  reauthed = false
): Promise<T> {
  const userCode = typeof payload.userCode === 'string' ? payload.userCode : null;

  if (withSession && !getSessionToken() && userCode && !reauthed) {
    await loginWithCode(userCode);
  }

  const { userCode: _omit, ...rest } = payload;
  const body = withSession
    ? { action, ...rest, sessionToken: getSessionToken() ?? undefined }
    : { action, ...payload };

  const { data, error } = await getSupabase().functions.invoke('game-api', { body });

  if (error) {
    const response = (error as { context?: unknown }).context;
    if (response instanceof Response) {
      let serverMessage = '';
      try {
        serverMessage = ((await response.json()) as { error?: string }).error ?? '';
      } catch {
        // Telo odgovora nije JSON; prikazuje se opšta poruka na srpskom.
      }
      const retryAfterHeader = response.headers.get('Retry-After');
      const retryAfterMs = retryAfterHeader ? Number(retryAfterHeader) * 1000 : undefined;
      const gameApiError = new GameApiError(
        serverMessage || SERVER_ERROR_MESSAGE,
        response.status,
        retryAfterMs
      );
      if (withSession && response.status === 401 && userCode && !reauthed) {
        setSessionToken(null);
        await loginWithCode(userCode);
        return invokeGameApi<T>(action, payload, true, true);
      }
      throw gameApiError;
    }
    // Odgovor nije ni stigao (nema mreže, timeout, blokiran zahtev).
    throw new GameApiError(networkErrorMessage(), 0);
  }

  return data as T;
}

export async function loginWithCode(
  userCode: string
): Promise<{ user: User; rank: number; needsProfile?: boolean }> {
  const data = await invokeGameApi<{
    user: User;
    rank: number;
    needsProfile?: boolean;
    sessionToken?: string;
  }>('login', { userCode });
  if (data.sessionToken) setSessionToken(data.sessionToken);
  return data;
}

export async function fetchUserByCode(userCode: string): Promise<{ user: User; rank: number }> {
  return invokeGameApi('user', { userCode }, true);
}

export async function updateProfile(
  userCode: string,
  username: string,
  avatar: string
): Promise<{ user: User; rank?: number }> {
  return invokeGameApi('update-profile', { userCode, username, avatar }, true);
}

/** Issues a short-lived, per-run token that submitScore must present, binding a claimed score to a real elapsed time. */
export async function startGameRun(userCode: string): Promise<{ runToken: string }> {
  return invokeGameApi('start-run', { userCode }, true);
}

const SUBMIT_RETRY_DELAYS_MS = [400, 1200];

/**
 * Sends a finished run. Network errors, 429, and 5xx are retried with backoff
 * (honoring the server's Retry-After on a 429); any other 4xx is thrown
 * immediately since repeating it cannot help.
 */
export async function submitScore(
  userCode: string,
  runToken: string,
  score: number,
  maxFloor: number,
  maxCombo: number,
  retryDelaysMs: readonly number[] = SUBMIT_RETRY_DELAYS_MS
): Promise<ScoreResponse> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await invokeGameApi<ScoreResponse>(
        'submit-score',
        { userCode, runToken, score, maxFloor, maxCombo },
        true
      );
    } catch (err) {
      const retryable = err instanceof GameApiError && err.retryable;
      if (!retryable || attempt >= retryDelaysMs.length) throw err;
      const delayMs =
        (err instanceof GameApiError && err.retryAfterMs) || retryDelaysMs[attempt];
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

export async function fetchLeaderboard(): Promise<{ leaderboard: LeaderboardEntry[]; totalPlayers: number }> {
  return invokeGameApi('leaderboard');
}
