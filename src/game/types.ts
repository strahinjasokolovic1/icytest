export type PlatformType = 'normal' | 'vanishing' | 'spring' | 'rocket';
export type GamePhase = 'playing' | 'paused' | 'gameover';
export type WallSide = 'left' | 'right';

export interface PlayerState {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  width: number;
  height: number;
  vx: number;
  vy: number;
  isGrounded: boolean;
  facingRight: boolean;
  isRocketFlying: boolean;
  rotation: number;
  isFlipping: boolean;
  flipRate: number;
  glowTier: number;
  startJumpY: number;
  startJumpFloor: number;
  avatar: string;
  touchingWall: boolean;
  lastWallSide: WallSide | null;
  lastScoredWallSide: WallSide | null;
  wallHitCooldown: number;
}

export interface Platform {
  floor: number;
  x: number;
  y: number;
  width: number;
  height: number;
  type: PlatformType;
  tiles: number;
  isCracked?: boolean;
  vanishTimer?: number;
  pulsePhase?: number;
  landCount: number;
  isCrumbling: boolean;
  crumbleTimer: number;
}

export interface ComboState {
  count: number;
  best: number;
  timer: number;
  timeout: number;
}

export interface InputState {
  left: boolean;
  right: boolean;
  tilt: number;
  tiltEnabled: boolean;
  jump: boolean;
  autoJump: boolean;
}

export interface ComboGauge {
  value: number;
  max: number;
  comboCount: number;
  labelText: string;
  displayTimer: number;
}

export interface DebugInfo {
  velocityX: number;
  velocityY: number;
  grounded: boolean;
  combo: number;
  comboTimer: number;
  currentPlatform: number | null;
  cameraY: number;
  activePlatforms: number;
}

export interface WorldView {
  width: number;
  height: number;
}
