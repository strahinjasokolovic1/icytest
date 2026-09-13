import { getSupabase } from './supabaseClient';
import type { LeaderboardEntry, ScoreResponse, User } from '../types';

async function invokeGameApi<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await getSupabase().functions.invoke('game-api', {
    body: { action, ...payload },
  });

  if (error) {
    const response = (error as { context?: Response }).context;
    if (response) {
      try {
        const body = (await response.json()) as { error?: string };
        throw new Error(body.error || error.message);
      } catch (parsed) {
        if (parsed instanceof Error && parsed.message !== error.message) {
          throw parsed;
        }
      }
    }
    throw new Error(error.message || 'Greška pri pozivu servera.');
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

export async function submitScore(
  userCode: string,
  score: number,
  maxFloor: number,
  maxCombo: number
): Promise<ScoreResponse> {
  return invokeGameApi('submit-score', { userCode, score, maxFloor, maxCombo });
}

export async function fetchLeaderboard(): Promise<{ leaderboard: LeaderboardEntry[]; totalPlayers: number }> {
  return invokeGameApi('leaderboard');
}
