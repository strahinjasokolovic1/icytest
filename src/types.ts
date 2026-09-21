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

export interface ScoreResponse {
  success: boolean;
  isNewHighScore: boolean;
  user: User;
  rank: number;
}

