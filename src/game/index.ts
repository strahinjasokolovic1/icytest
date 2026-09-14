export {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  FIXED_DT,
  GAME,
  GROUND_Y,
  LIQUID_HEIGHT,
  LIQUID_SURFACE_Y,
  MAX_PHYSICS_STEPS,
  PLAYER_SIZE,
  TILE_CORNER_RADIUS,
  TILE_SIZE,
  WALL_THICKNESS,
  evaluateComboText,
  jumpImpulse,
} from './config';
export { GameWorld, estimateFloorY } from './engine';
export type { GameEvent } from './events';
export type {
  ComboGauge,
  DebugInfo,
  InputState,
  Platform,
  PlatformType,
  PlayerState,
} from './types';
