export interface User {
  id: string;
  userCode: string;
  username: string;
  avatar: string;
  highScore: number;
  maxFloor: number;
  maxCombo: number;
  gamesPlayed: number;
  totalFloorsClimbed: number;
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
  gamesPlayed: number;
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

export type AvatarOption = {
  id: string;
  name: string;
  tag: string;
  flavor: string;
  color: string;
  accent: string;
  bgGradient: string;
  borderColor: string;
};

export const AVATAR_OPTIONS: AvatarOption[] = [
  {
    id: 'guarana-original',
    name: 'No Sleep Original',
    tag: 'ORIGINAL',
    flavor: 'Original Guarana Energy',
    color: 'from-emerald-500 to-lime-600',
    accent: '#22c55e',
    bgGradient: 'from-black via-zinc-900 to-emerald-950',
    borderColor: 'border-emerald-500',
  },
  {
    id: 'guarana-nosugar',
    name: 'No Sugar Dark',
    tag: 'NO SUGAR',
    flavor: 'Zero Sugar Owl',
    color: 'from-zinc-400 to-red-600',
    accent: '#ef4444',
    bgGradient: 'from-zinc-900 via-neutral-900 to-zinc-950',
    borderColor: 'border-red-500',
  },
  {
    id: 'guarana-asiana-kasa',
    name: 'Asiana Samurai',
    tag: 'ASIANA KASA',
    flavor: 'Strawberry & Passion Fruit',
    color: 'from-pink-500 to-cyan-500',
    accent: '#ec4899',
    bgGradient: 'from-pink-950 via-zinc-900 to-cyan-950',
    borderColor: 'border-pink-500',
  },
  {
    id: 'guarana-asiana-neko',
    name: 'Asiana Lucky Neko',
    tag: 'LUCKY NEKO',
    flavor: 'Lucky Lime & Raspberry',
    color: 'from-amber-400 to-yellow-500',
    accent: '#eab308',
    bgGradient: 'from-amber-950 via-zinc-900 to-yellow-950',
    borderColor: 'border-yellow-500',
  },
  {
    id: 'guarana-asiana-saiyan',
    name: 'Asiana Saiyan Ninja',
    tag: 'BLUE CANDY',
    flavor: 'Blue Candy Explosion',
    color: 'from-sky-500 to-amber-500',
    accent: '#38bdf8',
    bgGradient: 'from-blue-950 via-zinc-900 to-amber-950',
    borderColor: 'border-sky-500',
  },
  {
    id: 'guarana-joker',
    name: 'Guarana Joker',
    tag: 'JOKER x JOKIĆ',
    flavor: 'Joker Edition Nikola Jokić',
    color: 'from-blue-700 to-yellow-500',
    accent: '#3b82f6',
    bgGradient: 'from-slate-950 via-blue-950 to-indigo-950',
    borderColor: 'border-blue-500',
  },
];
