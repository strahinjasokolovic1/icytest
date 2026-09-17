import { CANVAS_WIDTH, GAME, WALL_THICKNESS, evaluateComboText } from './config';
import type { GameEvent } from './events';
import type { ComboState, InputState, PlayerState, Platform, WallSide, WorldView } from './types';
import { applyWallHitCombo } from './combo';
import { analogInput, axisAwayFromWall, axisIntoWall } from './player';

function intervalsOverlap(aX: number, aW: number, bX: number, bW: number) {
  return aX + aW > bX && aX < bX + bW;
}

function wallBounds(view: WorldView) {
  const width = view.width || CANVAS_WIDTH;
  return {
    left: WALL_THICKNESS,
    right: width - WALL_THICKNESS - GAME.PLAYER.size,
  };
}

export function resolveWallCollision(
  player: PlayerState,
  combo: ComboState,
  view: WorldView,
  dt: number,
  input: InputState,
  events: GameEvent[]
): number {
  player.wallHitCooldown = Math.max(0, player.wallHitCooldown - dt);

  const { left, right } = wallBounds(view);
  const axis = analogInput(input);
  const crossedLeft = player.vx < 0 && player.prevX >= left && player.x <= left;
  const crossedRight = player.vx > 0 && player.prevX <= right && player.x >= right;
  const pastLeft = player.x < left;
  const pastRight = player.x > right;

  const hitLeft = crossedLeft || (pastLeft && player.vx <= 0);
  const hitRight = crossedRight || (pastRight && player.vx >= 0);

  if (!hitLeft && !hitRight) {
    player.touchingWall = false;
    player.lastWallSide = null;
    if (player.x < left) player.x = left;
    if (player.x > right) player.x = right;
    return 0;
  }

  const side: WallSide = hitLeft ? 'left' : 'right';
  const incoming = Math.abs(player.vx);
  player.x = hitLeft ? left : right;

  if (player.wallPinned && axisIntoWall(side, axis)) {
    player.touchingWall = true;
    player.lastWallSide = side;
    player.vx = 0;
    player.vy = 0;
    return 0;
  }

  if (player.wallPinned && axisAwayFromWall(side, axis)) {
    player.wallPinned = false;
  }

  const movingIntoWall = (hitLeft && player.vx < 0) || (hitRight && player.vx > 0);
  const validHit =
    movingIntoWall &&
    !player.isGrounded &&
    !player.isRocketFlying &&
    incoming >= GAME.WALL.minHitSpeed &&
    player.wallHitCooldown <= 0 &&
    !player.touchingWall;

  if (!validHit) {
    player.touchingWall = true;
    player.lastWallSide = side;
    if (player.isGrounded) {
      player.vx = 0;
    } else if (movingIntoWall) {
      player.vx = 0;
    }
    return 0;
  }

  if (player.lastBounceSide === side && axisIntoWall(side, axis)) {
    player.wallPinned = true;
    player.touchingWall = true;
    player.lastWallSide = side;
    player.vx = 0;
    player.vy = 0;
    return 0;
  }

  const bounceDir = hitLeft ? 1 : -1;
  const transferred = Math.max(GAME.WALL.bounceVelocity, incoming * GAME.WALL.bounceMultiplier);
  player.vx = bounceDir * transferred + bounceDir * GAME.WALL.control;
  const cap = player.isRocketFlying
    ? Math.max(GAME.ROCKET.maxSpeed, GAME.PLAYER.speedCap)
    : GAME.PLAYER.speedCap;
  if (Math.abs(player.vx) > cap) {
    player.vx = Math.sign(player.vx) * cap;
  }

  player.facingRight = bounceDir > 0;
  player.touchingWall = true;
  player.lastWallSide = side;
  player.lastBounceSide = side;
  player.wallPinned = false;
  player.wallHitCooldown = GAME.WALL.hitCooldown;

  const { score, count } = applyWallHitCombo(combo);
  const label = evaluateComboText(count);
  events.push({
    type: 'wallHit',
    side,
    x: hitLeft ? left : right + player.width,
    y: player.y + player.height / 2,
    comboCount: count,
    scoreAdded: score,
    label,
  });
  events.push({ type: 'comboIncrease', comboCount: count });
  return score;
}

export function resolvePlatformLandings(
  player: PlayerState,
  platforms: Platform[],
  rocketTimer: number,
  events: GameEvent[]
): Platform | null {
  player.isGrounded = false;
  if (player.vy < 0 || rocketTimer > 0) return null;

  const prevBottom = player.prevY + player.height;
  const currentBottom = player.y + player.height;

  for (const plat of platforms) {
    if (plat.isCracked || plat.isCrumbling) continue;
    if (!intervalsOverlap(player.x, player.width, plat.x, plat.width)) continue;
    if (prevBottom > plat.y) continue;
    if (currentBottom < plat.y) continue;

    player.y = plat.y - player.height;
    player.vy = 0;
    player.isGrounded = true;
    player.isFlipping = false;
    player.rotation = 0;
    player.glowTier = 0;
    player.touchingWall = false;
    player.wallPinned = false;
    player.lastBounceSide = null;

    const floorsJumped = Math.max(0, plat.floor - player.startJumpFloor);
    events.push({ type: 'landing', platform: plat, floorsJumped });
    return plat;
  }

  return null;
}
