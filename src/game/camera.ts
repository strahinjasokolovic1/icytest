import { GAME } from './config';
import type { PlayerState } from './types';

export function updateCamera(cameraY: number, player: PlayerState, viewHeight: number) {
  const followY = player.y - viewHeight * GAME.CAMERA.followThreshold;
  const target = Math.min(0, followY);
  if (target < cameraY) {
    return cameraY + (target - cameraY) * GAME.CAMERA.followSpeed;
  }
  return cameraY;
}

export function worldToScreenY(worldY: number, cameraY: number) {
  return worldY - cameraY;
}
