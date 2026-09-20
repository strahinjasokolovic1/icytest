import {
  CANVAS_WIDTH,
  GAME,
  GROUND_Y,
  PLAY_LEFT,
  PLAY_RIGHT,
  TILE_SIZE,
  difficulty01,
  jumpHeightForSpeed,
} from './config';
import type { Platform, PlatformType, PlayerState } from './types';

function intervalOverlap(aX: number, aW: number, bX: number, bW: number) {
  return Math.min(aX + aW, bX + bW) - Math.max(aX, bX);
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

// Platforms shrink at this fraction of the normal difficulty rate.
const PLATFORM_SHRINK_RATE = 0.25;

function platformWidthForFloor(floor: number) {
  const d = difficulty01(floor * PLATFORM_SHRINK_RATE);
  const maxW = GAME.PLATFORM.maxWidth;
  const minW = lerp(GAME.PLATFORM.minWidth, GAME.PLATFORM.lateMinWidth, d);
  const tiles = Math.max(2, Math.round(lerp(maxW, minW, d) / TILE_SIZE));
  return { tiles, width: tiles * TILE_SIZE };
}

function verticalGapForFloor(floor: number) {
  const d = difficulty01(floor);
  const base = lerp(GAME.PLATFORM.minVerticalGap, GAME.PLATFORM.maxVerticalGap, d);
  const jitter = (Math.random() - 0.5) * 16;
  const reachable = jumpHeightForSpeed(GAME.PLAYER.maxSpeed * (0.38 + d * 0.42)) * 0.9;
  return clamp(
    base + jitter,
    GAME.PLATFORM.minVerticalGap,
    Math.min(GAME.PLATFORM.maxVerticalGap, Math.max(GAME.PLATFORM.minVerticalGap, reachable))
  );
}

function pickPlatformType(floor: number): PlatformType {
  const rand = Math.random();
  if (floor > 4 && rand < 0.038) return 'rocket';
  if (floor > 3 && rand >= 0.038 && rand < 0.18) return 'spring';
  if (floor > 5 && rand >= 0.18 && rand < 0.36) return 'vanishing';
  return 'normal';
}

function reachableDx(prev: Platform, floor: number) {
  const d = difficulty01(floor);
  const gap = lerp(GAME.PLATFORM.minVerticalGap, GAME.PLATFORM.maxVerticalGap, d);
  const jumpV = Math.sqrt(2 * GAME.PLAYER.gravity * Math.max(24, gap));
  const airTime = (2 * jumpV) / GAME.PLAYER.gravity;
  const travelSpeed = GAME.PLAYER.maxSpeed * (0.45 + d * 0.35);
  return travelSpeed * airTime * 0.72 + prev.width * 0.35;
}

function clampPlayableX(x: number, width: number, prev: Platform | null, floor: number) {
  const maxX = PLAY_RIGHT - width;
  x = clamp(Math.floor(x), PLAY_LEFT, maxX);
  if (!prev || prev.floor <= 0) return x;

  const reach = reachableDx(prev, floor);
  const prevCenter = prev.x + prev.width / 2;
  const minCenter = prevCenter - reach;
  const maxCenter = prevCenter + reach;
  const minX = clamp(Math.floor(minCenter - width / 2), PLAY_LEFT, maxX);
  const maxReachX = clamp(Math.floor(maxCenter - width / 2), PLAY_LEFT, maxX);
  if (minX <= maxReachX) {
    x = clamp(x, minX, maxReachX);
  }

  const overlap = intervalOverlap(prev.x, prev.width, x, width);
  if (overlap > TILE_SIZE) {
    const rightX = clamp(prev.x + prev.width - TILE_SIZE, PLAY_LEFT, maxX);
    const leftX = clamp(prev.x + TILE_SIZE - width, PLAY_LEFT, maxX);
    const rightOverlap = intervalOverlap(prev.x, prev.width, rightX, width);
    const leftOverlap = intervalOverlap(prev.x, prev.width, leftX, width);
    if (rightOverlap <= TILE_SIZE && leftOverlap <= TILE_SIZE) {
      x = Math.abs(rightX - x) <= Math.abs(leftX - x) ? rightX : leftX;
    } else if (rightOverlap <= TILE_SIZE) {
      x = rightX;
    } else if (leftOverlap <= TILE_SIZE) {
      x = leftX;
    }
  }

  return x;
}

export function createFloorPlatform(floor: number, prev?: Platform | null): Platform {
  const { tiles, width } = platformWidthForFloor(floor);
  const maxX = PLAY_RIGHT - width;
  const gap = verticalGapForFloor(floor);
  const y = prev && floor > 0 ? prev.y - gap : GROUND_Y;

  let x: number;
  if (floor <= 14) {
    const band = Math.max(8, Math.floor((maxX - PLAY_LEFT) * 0.38));
    x = floor % 2 === 1
      ? PLAY_LEFT + Math.floor(Math.random() * band)
      : maxX - Math.floor(Math.random() * band);
  } else if (prev) {
    const shift = lerp(GAME.PLATFORM.minHorizontalGap, GAME.PLATFORM.maxHorizontalShift, difficulty01(floor));
    const dir = Math.random() < 0.5 ? -1 : 1;
    x = prev.x + dir * (GAME.PLATFORM.minHorizontalGap + Math.random() * shift);
  } else {
    x = PLAY_LEFT + Math.random() * Math.max(8, maxX - PLAY_LEFT);
  }

  x = clampPlayableX(x, width, prev ?? null, floor);

  return {
    floor,
    x,
    y,
    width,
    height: TILE_SIZE,
    tiles,
    type: pickPlatformType(floor),
    pulsePhase: Math.random() * Math.PI * 2,
    landCount: 0,
    isCrumbling: false,
    crumbleTimer: GAME.PLATFORM.crumbleDuration,
  };
}

export function createGroundPlatform(): Platform {
  const groundTiles = Math.max(5, Math.floor((PLAY_RIGHT - PLAY_LEFT) / TILE_SIZE));
  const groundWidth = groundTiles * TILE_SIZE;
  return {
    floor: 0,
    x: Math.floor((CANVAS_WIDTH - groundWidth) / 2),
    y: GROUND_Y,
    width: groundWidth,
    height: TILE_SIZE,
    tiles: groundTiles,
    type: 'normal',
    pulsePhase: 0,
    landCount: 0,
    isCrumbling: false,
    crumbleTimer: -1,
  };
}

export function spawnInitialPlatforms() {
  const plats: Platform[] = [createGroundPlatform()];
  for (let f = 1; f <= GAME.PLATFORM.generationDistance; f++) {
    plats.push(createFloorPlatform(f, plats[plats.length - 1]));
  }
  return plats;
}

export function ensurePlatformsAhead(platforms: Platform[], player: PlayerState, nextFloor: number) {
  const avgGap = (GAME.PLATFORM.minVerticalGap + GAME.PLATFORM.maxVerticalGap) / 2;
  const playerFloorEst = Math.max(0, Math.round((GROUND_Y - player.y) / avgGap));
  let floor = nextFloor;
  while (floor <= playerFloorEst + GAME.PLATFORM.generationDistance) {
    const prev = platforms.find((p) => p.floor === floor - 1) ?? platforms[platforms.length - 1] ?? null;
    platforms.push(createFloorPlatform(floor, prev));
    floor += 1;
  }
  return floor;
}

export function recyclePlatforms(
  platforms: Platform[],
  cameraY: number,
  viewHeight: number,
  liquidTopWorld: number,
  onCrumble: (plat: Platform) => void,
  onSubmerge: (plat: Platform) => void
) {
  const cullY = cameraY + viewHeight + GAME.PLATFORM.cleanupDistance;
  const kept: Platform[] = [];
  for (const plat of platforms) {
    if (plat.isCracked) continue;
    if (plat.y + plat.height >= liquidTopWorld) {
      onSubmerge(plat);
      continue;
    }
    if (plat.isCrumbling) {
      plat.crumbleTimer -= 1;
      if (plat.crumbleTimer <= 0) {
        onCrumble(plat);
        continue;
      }
    }
    if (plat.y >= cullY) continue;
    kept.push(plat);
  }
  return kept;
}
