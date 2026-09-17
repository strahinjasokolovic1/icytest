import { GAME, jumpImpulse } from './config';
import type { InputState, PlayerState, WallSide } from './types';

export function analogInput(input: InputState): number {
  if (input.tiltEnabled && Math.abs(input.tilt) > 0.09) {
    return Math.sign(input.tilt) * Math.pow(Math.abs(input.tilt), 1.12);
  }
  if (input.left && !input.right) return -1;
  if (input.right && !input.left) return 1;
  return 0;
}

export function axisAwayFromWall(side: WallSide, axis: number) {
  return (side === 'left' && axis > 0) || (side === 'right' && axis < 0);
}

export function axisIntoWall(side: WallSide, axis: number) {
  return (side === 'left' && axis < 0) || (side === 'right' && axis > 0);
}

export function updateHorizontalMovement(player: PlayerState, input: InputState, dt: number) {
  const axis = analogInput(input);
  if (player.wallPinned) {
    const pinSide = player.lastWallSide ?? player.lastBounceSide;
    if (pinSide && axisAwayFromWall(pinSide, axis)) {
      player.wallPinned = false;
    } else {
      player.vx = 0;
      return;
    }
  }
  const accel = player.isGrounded ? GAME.PLAYER.acceleration : GAME.PLAYER.airAcceleration;
  const friction = player.isGrounded ? GAME.PLAYER.friction : GAME.PLAYER.airFriction;
  const rocketCap = player.isRocketFlying
    ? Math.max(GAME.ROCKET.maxSpeed, GAME.PLAYER.speedCap)
    : GAME.PLAYER.speedCap;

  if (axis !== 0) {
    const sameDir = player.vx === 0 || Math.sign(player.vx) === Math.sign(axis);
    const belowRunCap = Math.abs(player.vx) < GAME.PLAYER.maxSpeed;
    if (!sameDir || belowRunCap) {
      player.vx += axis * accel * dt;
      if (sameDir && Math.abs(player.vx) > GAME.PLAYER.maxSpeed) {
        player.vx = Math.sign(axis) * GAME.PLAYER.maxSpeed;
      }
    }
    player.facingRight = axis > 0;
  } else {
    const mag = Math.abs(player.vx);
    const reduce = friction * dt;
    if (reduce >= mag) {
      player.vx = 0;
    } else {
      player.vx -= Math.sign(player.vx) * reduce;
    }
  }

  if (Math.abs(player.vx) > rocketCap) {
    player.vx = Math.sign(player.vx) * rocketCap;
  }
}

export function updateVerticalMovement(player: PlayerState, rocketTimer: number, dt: number) {
  if (rocketTimer > 0) {
    player.wallPinned = false;
    player.isRocketFlying = true;
    player.vy = GAME.ROCKET.speed;
    player.isGrounded = false;
    player.isFlipping = true;
    return;
  }

  player.isRocketFlying = false;
  if (player.wallPinned) {
    player.vy = 0;
    return;
  }
  if (!player.isGrounded) {
    player.vy += GAME.PLAYER.gravity * dt;
  }
}

export function integratePlayer(player: PlayerState, dt: number) {
  player.prevX = player.x;
  player.prevY = player.y;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
}

export function applyJump(player: PlayerState, withFlip: boolean) {
  const speedAbs = Math.abs(player.vx);
  player.vy = jumpImpulse(speedAbs);
  player.isGrounded = false;
  player.startJumpY = player.y;

  const avgGap = (GAME.PLATFORM.minVerticalGap + GAME.PLATFORM.maxVerticalGap) / 2;
  const predictedFloors = Math.floor(
    (player.vy * player.vy) / (2 * GAME.PLAYER.gravity) / avgGap
  );
  if (withFlip && predictedFloors >= 4) {
    player.isFlipping = true;
    player.flipRate = predictedFloors >= 8 ? GAME.VISUAL.flipDegFast : GAME.VISUAL.flipDegPerFrame;
    player.glowTier = predictedFloors >= 8 ? 2 : 1;
  } else {
    player.isFlipping = false;
    player.rotation = 0;
    player.flipRate = GAME.VISUAL.flipDegPerFrame;
    player.glowTier = 0;
  }

  return { speedAbs, predictedFloors, superJump: predictedFloors >= 4 };
}

export function updateFlip(player: PlayerState, dt: number) {
  if (player.isFlipping) {
    player.rotation += (player.flipRate || GAME.VISUAL.flipDegPerFrame) * (dt / (1 / 60));
    if (player.rotation >= 360) player.rotation -= 360;
  } else {
    player.rotation = 0;
  }
}
