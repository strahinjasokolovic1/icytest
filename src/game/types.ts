export type PlatformType = 'normal' | 'vanishing' | 'spring' | 'rocket';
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
  standTime: number;
}

export interface ComboState {
  count: number;
  best: number;
  timer: number;
  timeout: number;
  /** Player Y at the last scored wall hit; the next hit must be this much higher to count. */
  anchorY: number | null;
}

/**
 * Everything the player can influence in one physics step. This is exactly what gets
 * recorded and replayed on the server, so it must contain only discrete values: tilt
 * is an integer in [-TILT_STEPS, TILT_STEPS] (0 = tilt off or inside the dead zone),
 * already shaped on the client (see quantizeTilt).
 */
export interface InputState {
  left: boolean;
  right: boolean;
  tilt: number;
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
