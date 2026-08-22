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

export async function loginWithCode(userCode: string): Promise<{ user: User; rank: number }> {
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

export async function startGameRun(userCode: string): Promise<{ runToken: string }> {
  return invokeGameApi('start-run', { userCode });
}

export async function submitScore(
  userCode: string,
  score: number,
  maxFloor: number,
  maxCombo: number,
  runToken: string
): Promise<ScoreResponse> {
  return invokeGameApi('submit-score', { userCode, runToken, score, maxFloor, maxCombo });
}

export async function fetchLeaderboard(): Promise<{ leaderboard: LeaderboardEntry[]; totalPlayers: number }> {
  const { data, error, count } = await getSupabase()
    .from('leaderboard')
    .select('id, username, high_score, time_of_result, avatar, max_floor, max_combo', { count: 'exact' })
    .order('high_score', { ascending: false })
    .limit(40);

  if (error) {
    throw new Error(error.message);
  }

  const leaderboard = (data ?? []).map((row, index) => ({
    id: String(row.id),
    userCode: '',
    username: row.username || 'Igrač',
    avatar: row.avatar || 'guarana-original',
    highScore: Number(row.high_score ?? 0),
    maxFloor: Number(row.max_floor ?? 0),
    maxCombo: Number(row.max_combo ?? 0),
    createdAt: String(row.time_of_result ?? ''),
    rank: index + 1,
  }));

  return { leaderboard, totalPlayers: count ?? leaderboard.length };
}
