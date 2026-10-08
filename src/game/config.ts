/**
 * Central gameplay constants. Values are in world pixels and seconds
 * so the fixed 60 Hz step stays FPS-independent via deltaTime.
 *
 * Legacy arcade numbers were authored per 60 FPS frame; they are converted
 * with * 60 (velocity) and * 3600 (acceleration / gravity).
 */

export const CANVAS_WIDTH = 480;
export const CANVAS_HEIGHT = 640;
// Tallest world view (≈ a 9:19.5 phone). Taller screens are letterboxed so an
// extra-tall window can't reveal more of the tower.
export const MAX_CANVAS_HEIGHT = 1040;
export const LIQUID_HEIGHT = 100;
export const TILE_SIZE = 32;
export const PLAYER_SIZE = 48;
export const WALL_THICKNESS = 18;
export const PLAY_LEFT = 28;
export const PLAY_RIGHT = CANVAS_WIDTH - 28;

export const LIQUID_SURFACE_Y = CANVAS_HEIGHT - LIQUID_HEIGHT;
export const GROUND_Y = LIQUID_SURFACE_Y - TILE_SIZE - 12;

export const FIXED_DT = 1 / 60;
export const MAX_PHYSICS_STEPS = 5;

/**
 * Bump on ANY change to gameplay (physics, constants, platform generation, scoring).
 * The server replays runs with its own copy of the engine and rejects recordings
 * made by a different version, since they would replay differently.
 */
export const ENGINE_VERSION = 2;

/**
 * The simulation always sees a 480x640 view, on every device. Camera, liquid and
 * death depend on view height, so a taller simulated view on phones made the game
 * easier there (and let a player bounce on a spring forever), and made runs depend
 * on the screen. Tall screens now only draw more of the tower above (see the render
 * offset in IcyTowerCanvas).
 */
export const SIM_VIEW = { width: CANVAS_WIDTH, height: CANVAS_HEIGHT } as const;

/** Tilt is recorded as an integer in [-TILT_STEPS, TILT_STEPS]; the engine divides it back. */
export const TILT_STEPS = 50;

export const GAME = {
  PLAYER: {
    acceleration: 0.85 * 3600,
    airAcceleration: 0.62 * 3600,
    maxSpeed: 7 * 60,
    speedCap: 16 * 60,
    friction: 0.72 * 3600,
    airFriction: 0.18 * 3600,
    gravity: 0.5 * 3600,
    jumpVelocity: -12.3 * 60,
    maxJumpHeight: TILE_SIZE * 15,
    jumpBoostK: 0.5,
    jumpSuperK: 0.05 / 60,
    jumpBufferTime: 0.12,
    size: PLAYER_SIZE,
  },
  WALL: {
    bounceVelocity: 4.2 * 60,
    bounceMultiplier: 1.18,
    control: 1.15 * 60,
    hitCooldown: 0.14,
    minHitSpeed: 2.15 * 60,
  },
  COMBO: {
    timeout: 2.6,
    scoreMultiplier: 120,
    // A wall hit only extends the combo if the player climbed at least half of the
    // minimum floor gap since the last scored hit, so bouncing wall-to-wall in place
    // scores nothing. Half, not a full floor: hits land at different points of the
    // jump arc, so a player climbing one floor per hit can still show less than a
    // full gap between two hits.
    minClimbPerHit: 46,
  },
  PLATFORM: {
    minWidth: TILE_SIZE * 3,
    maxWidth: TILE_SIZE * 5,
    lateMinWidth: TILE_SIZE * 2,
    minVerticalGap: 92,
    maxVerticalGap: 170,
    minHorizontalGap: TILE_SIZE,
    maxHorizontalShift: 220,
    generationDistance: 28,
    cleanupDistance: 80,
    crumbleDuration: 36,
    // The starting ground crumbles this many seconds into a run so a player cannot
    // farm wall-bounce combo on it forever (the server bounds combo by floor climbed).
    groundLifetime: 15,
    normalMaxLands: 3,
    // Sa isključenim autojumpom pravilo `normalMaxLands` se nikad ne aktivira (igrač koji ne
    // skače sleti na tile samo jednom), pa tile umire i posle ovoliko sekundi stajanja na njemu.
    manualIdleLifetime: 4,
    manualIdleWarning: 1,
    vanishDelay: 0.3,
  },
  CAMERA: {
    // The camera keeps the player this far above the bottom edge on every screen
    // size (0.58 of the base 640px view), so a taller view only shows more of the
    // tower ahead and never adds room to fall before the liquid.
    bottomOffset: 0.58 * CANVAS_HEIGHT,
    followSpeed: 0.16,
  },
  DIFFICULTY: {
    increaseRate: 1 / 90,
  },
  ROCKET: {
    // Flight + coast ≈ TILE_SIZE * 42 (1344px) total climb.
    duration: 0.751,
    speed: -20.5 * 60,
    launchSpeed: -23.5 * 60,
    maxSpeed: 11.5 * 60,
    score: 2000,
  },
  SPRING: {
    bonusHeight: TILE_SIZE * 8,
    strongHeight: TILE_SIZE * 20,
  },
  VISUAL: {
    flipDegPerFrame: 18,
    flipDegFast: 32,
    comboLabelFrames: 60,
  },
} as const;

export function jumpImpulse(speedAbs: number): number {
  const { jumpVelocity, jumpBoostK, jumpSuperK, gravity, maxJumpHeight } = GAME.PLAYER;
  const v = jumpVelocity - (jumpBoostK * speedAbs + jumpSuperK * speedAbs * speedAbs);
  // Velocities are negative (up), so max() picks the slower launch.
  return Math.max(v, -Math.sqrt(2 * gravity * maxJumpHeight));
}

export function jumpHeightForSpeed(speedAbs: number): number {
  const v = Math.abs(jumpImpulse(speedAbs));
  return (v * v) / (2 * GAME.PLAYER.gravity);
}

export function springImpulse(speedAbs: number): number {
  const height = jumpHeightForSpeed(speedAbs) + GAME.SPRING.bonusHeight;
  return -Math.sqrt(2 * GAME.PLAYER.gravity * height);
}

export function difficulty01(floor: number): number {
  return Math.max(0, Math.min(1, floor * GAME.DIFFICULTY.increaseRate));
}

export function evaluateComboText(comboCount: number): string {
  if (comboCount >= 10) return 'HYPER!';
  if (comboCount >= 8) return 'SUPER!';
  if (comboCount >= 6) return 'GREAT!';
  if (comboCount >= 4) return 'SWEET!';
  if (comboCount >= 2) return 'GOOD!';
  return 'HIT!';
}
