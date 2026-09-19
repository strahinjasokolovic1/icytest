export interface User {
  id: string;
  userCode: string;
  username: string;
  avatar: string;
  highScore: number;
  maxFloor: number;
  maxCombo: number;
  createdAt: string;
}

export interface LeaderboardEntry {
  id: string;
  userCode: string;
  username: string;
  avatar: string;
  highScore: number;
  maxFloor: number;
  maxCombo: number;
  createdAt: string;
  rank?: number;
}

export interface ScoreSubmission {
  userCode: string;
  score: number;
  maxFloor: number;
  maxCombo: number;
}

export interface ScoreResponse {
  success: boolean;
  isNewHighScore: boolean;
  user: User;
  rank: number;
}

export interface SoundSettings {
  muted: boolean;
  volume: number;
}

