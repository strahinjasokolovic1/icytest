/**
 * Canvas drawing for the tower. Pure functions over an explicit state: nothing
 * here reads React state, so the render loop stays a thin sequence of calls.
 */
import { CANVAS_WIDTH, GAME, LIQUID_HEIGHT, TILE_SIZE, WALL_THICKNESS } from './config';
import { estimateFloorY } from './engine';
import type { ComboGauge, DebugInfo, Platform, PlayerState } from './types';
import { drawPlatform } from '../lib/platformSprites';
import { getSkin, getSkinImage } from '../lib/skins';
import { FONT_BODY, FONT_DISPLAY, S2S } from '../theme';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  alpha: number;
  life: number;
  isRocketTrail?: boolean;
  isShard?: boolean;
  rotation?: number;
  vRot?: number;
}

export interface ToxicBubble {
  x: number;
  relY: number;
  size: number;
  phase: number;
  alpha: number;
}

export interface ComboPopup {
  id: number;
  text: string;
  score: number;
  x: number;
  y: number;
  alpha: number;
  scale: number;
  color?: string;
}

const MAX_PARTICLES = 70;

export function createToxicBubbles(): ToxicBubble[] {
  const bubbles: ToxicBubble[] = [];
  for (let i = 0; i < 14; i++) {
    bubbles.push({
      x: 28 + Math.random() * (CANVAS_WIDTH - 56),
      relY: Math.random() * (LIQUID_HEIGHT - 16) + 8,
      size: Math.random() * 5 + 2,
      phase: Math.random() * Math.PI * 2,
      alpha: Math.random() * 0.55 + 0.3,
    });
  }
  return bubbles;
}

export function spawnParticles(
  particles: Particle[],
  x: number,
  y: number,
  color: string,
  count: number = 8,
  isRocket: boolean = false,
  isShards: boolean = false
) {
  const room = Math.max(0, MAX_PARTICLES - particles.length);
  const spawn = Math.min(count, room);
  for (let i = 0; i < spawn; i++) {
    particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * (isShards ? 8 : isRocket ? 6 : 4.5),
      vy: isShards ? Math.random() * 7 - 4 : isRocket ? Math.random() * 5 + 3 : (Math.random() - 0.5) * 4 - 1.5,
      color,
      size: isShards ? Math.random() * 7 + 4 : Math.random() * (isRocket ? 6 : 5) + 2,
      alpha: 1,
      life: 1,
      isRocketTrail: isRocket,
      isShard: isShards,
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.2,
    });
  }
}

export function pushComboPopup(
  popups: ComboPopup[],
  text: string,
  bonusScore: number,
  x: number,
  y: number,
  color: string = '#facc15'
) {
  popups.push({
    id: Date.now() + Math.random(),
    text,
    score: bonusScore,
    x: Math.max(120, Math.min(360, x)),
    y: y - 20,
    alpha: 1.0,
    scale: 1.45,
    color,
  });
}

/** Text with the black outline the whole UI uses. */
export function outlinedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill: string,
  strokeW = 4
) {
  ctx.lineJoin = 'round';
  ctx.lineWidth = strokeW;
  ctx.strokeStyle = S2S.ink;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

/** Small tilted label plate used for the record markers. */
function drawChip(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill: string,
  color: string
) {
  ctx.save();
  ctx.font = `900 11px ${FONT_DISPLAY}`;
  const tw = ctx.measureText(text.toUpperCase()).width;
  ctx.translate(x, y);
  ctx.rotate((-2 * Math.PI) / 180);
  ctx.fillStyle = S2S.ink;
  ctx.fillRect(-1, -14, tw + 14, 20);
  ctx.fillStyle = fill;
  ctx.fillRect(1, -12, tw + 10, 16);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.fillText(text.toUpperCase(), 6, 0);
  ctx.restore();
}

/**
 * A body of liquid with a saw-tooth top edge and a black outline — the death tide
 * at the bottom of the screen and the level inside the combo gauge are the same shape.
 */
function drawZigzagLiquid(
  ctx: CanvasRenderingContext2D,
  o: {
    left: number;
    right: number;
    topY: number;
    bottomY: number;
    tooth: number;
    depth: number;
    shift: number;
    fill: string | CanvasGradient;
    lineWidth: number;
  }
) {
  const clampX = (x: number) => Math.max(o.left, Math.min(o.right, x));
  ctx.beginPath();
  ctx.moveTo(o.left, o.bottomY);
  ctx.lineTo(o.left, o.topY);
  for (let i = -2; o.left + i * o.tooth <= o.right + o.tooth * 2; i++) {
    const tx = o.left + i * o.tooth + o.shift;
    const ty = o.topY + (Math.abs(i) % 2 === 0 ? -o.depth : 0);
    ctx.lineTo(clampX(tx), ty);
  }
  ctx.lineTo(o.right, o.bottomY);
  ctx.closePath();
  ctx.fillStyle = o.fill;
  ctx.fill();
  ctx.lineJoin = 'miter';
  ctx.lineWidth = o.lineWidth;
  ctx.strokeStyle = S2S.ink;
  ctx.stroke();
}

/** Dashed lines marking the player's own best floor and the global #1. */
export function drawTargetMarkers(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  o: { playerMaxFloor: number; globalTopScore: number; globalTopUser: string }
) {
  if (o.playerMaxFloor > 0) {
    const pbY = estimateFloorY(o.playerMaxFloor);
    ctx.strokeStyle = S2S.white;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 4]);
    ctx.beginPath();
    ctx.moveTo(18, pbY);
    ctx.lineTo(canvasWidth - 18, pbY);
    ctx.stroke();
    ctx.setLineDash([]);
    drawChip(ctx, `Lični rekord: L${o.playerMaxFloor}`, 26, pbY - 8, S2S.blue, S2S.white);
  }

  if (o.globalTopScore > 0) {
    const topFloorApprox = Math.round(o.globalTopScore / 170);
    const topY = estimateFloorY(topFloorApprox);
    ctx.strokeStyle = S2S.yellow;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(18, topY);
    ctx.lineTo(canvasWidth - 18, topY);
    ctx.stroke();
    ctx.setLineDash([]);
    drawChip(
      ctx,
      `Top #1 (${o.globalTopUser}): L${topFloorApprox}`,
      canvasWidth - 230,
      topY - 8,
      S2S.yellow,
      S2S.ink
    );
  }
}

/** Platforms as cap | filler | emblem | filler | cap, never squashed. */
export function drawPlatforms(
  ctx: CanvasRenderingContext2D,
  platforms: Platform[],
  cameraY: number,
  canvasHeight: number,
  time: number,
  reducedMotion: boolean
) {
  for (const plat of platforms) {
    if (plat.isCracked) continue;
    if (plat.y < cameraY - TILE_SIZE * 2 || plat.y > cameraY + canvasHeight + TILE_SIZE) continue;

    const pulse = Math.sin(time * 0.008 + (plat.pulsePhase || 0)) * 0.5 + 0.5;
    const crumblingBlink = plat.isCrumbling && Math.floor(plat.crumbleTimer / 4) % 2 === 0;

    const idleLeft = GAME.PLATFORM.manualIdleLifetime - plat.standTime;

    ctx.save();
    if (plat.isCrumbling) {
      ctx.globalAlpha = crumblingBlink ? 0.35 : 0.9;
    } else if (plat.vanishTimer !== undefined) {
      ctx.globalAlpha = Math.floor(plat.vanishTimer * 30) % 2 === 0 ? 0.45 : 0.9;
    } else if (plat.standTime > 0 && idleLeft <= GAME.PLATFORM.manualIdleWarning) {
      ctx.globalAlpha = reducedMotion
        ? 0.55
        : Math.floor(plat.standTime * 12) % 2 === 0
          ? 0.45
          : 0.95;
    }

    if (!drawPlatform(ctx, plat.type, plat.x, plat.y, plat.width)) {
      ctx.fillStyle =
        plat.type === 'rocket'
          ? S2S.blue
          : plat.type === 'spring'
            ? S2S.yellow
            : plat.type === 'vanishing'
              ? S2S.yellowWarm
              : S2S.white;
      ctx.fillRect(plat.x, plat.y, plat.width, plat.height);
      ctx.strokeStyle = S2S.ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(plat.x, plat.y, plat.width, plat.height);
    }

    if ((plat.type === 'rocket' || plat.type === 'spring') && !reducedMotion) {
      ctx.globalAlpha = 0.35 + pulse * 0.5;
      ctx.strokeStyle = S2S.yellow;
      ctx.lineWidth = 2;
      ctx.strokeRect(plat.x - 2, plat.y - 2, plat.width + 4, plat.height + 4);
    }
    ctx.restore();
  }
}

/** Advances every particle and draws it; dead ones are removed in place. */
export function drawParticles(
  ctx: CanvasRenderingContext2D,
  particles: Particle[],
  visualScale: number
) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * visualScale;
    p.y += p.vy * visualScale;
    if (p.rotation !== undefined && p.vRot !== undefined) {
      p.rotation += p.vRot * visualScale;
    }
    p.alpha -= (p.isRocketTrail ? 0.045 : p.isShard ? 0.025 : 0.03) * visualScale;

    if (p.alpha <= 0) {
      particles.splice(i, 1);
      continue;
    }

    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;

    if (p.isShard) {
      ctx.translate(p.x, p.y);
      if (p.rotation) ctx.rotate(p.rotation);
      ctx.beginPath();
      ctx.moveTo(-p.size / 2, -p.size / 2);
      ctx.lineTo(p.size / 2, -p.size / 3);
      ctx.lineTo(p.size / 3, p.size / 2);
      ctx.lineTo(-p.size / 3, p.size / 2);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawPlayer(ctx: CanvasRenderingContext2D, p: PlayerState) {
  const skin = getSkin(p.avatar);
  const skinImg = getSkinImage(p.avatar);
  const outlineW = p.isRocketFlying
    ? 4
    : p.glowTier >= 2
      ? 3
      : p.glowTier >= 1 || Math.abs(p.vx) > GAME.PLAYER.maxSpeed || p.isFlipping
        ? 2
        : 0;

  ctx.save();
  const pivotY = p.y + p.height * 0.6;
  ctx.translate(p.x + p.width / 2, pivotY);
  if (p.rotation) {
    ctx.rotate((p.rotation * Math.PI) / 180);
  }
  if (!p.facingRight) {
    ctx.scale(-1, 1);
  }

  if (skinImg.complete && skinImg.naturalWidth > 0) {
    const fit = Math.min((p.height * 1.15) / skin.height, (p.width * 1.15) / skin.width);
    const dw = skin.width * fit;
    const dh = skin.height * fit;
    const dx = -dw / 2;
    const dy = p.y + p.height - pivotY - dh;
    if (outlineW > 0) {
      ctx.shadowColor = S2S.yellow;
      ctx.shadowBlur = 0;
      for (const [ox, oy] of [[-outlineW, 0], [outlineW, 0], [0, -outlineW], [0, outlineW]]) {
        ctx.shadowOffsetX = ox;
        ctx.shadowOffsetY = oy;
        ctx.drawImage(skinImg, dx, dy, dw, dh);
      }
      ctx.shadowColor = 'transparent';
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    }
    ctx.drawImage(skinImg, dx, dy, dw, dh);
  } else {
    const fy = p.y + p.height - pivotY - p.height;
    ctx.fillStyle = S2S.blue;
    ctx.fillRect(-p.width / 2, fy, p.width, p.height);
    ctx.strokeStyle = S2S.ink;
    ctx.lineWidth = 3;
    ctx.strokeRect(-p.width / 2, fy, p.width, p.height);
  }

  ctx.restore();
}

/** Yellow mass with a black zigzag edge at the bottom of the screen. */
export function drawDeathTide(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  bubbles: ToxicBubble[],
  time: number,
  reducedMotion: boolean
) {
  const liquidTopY = canvasHeight - LIQUID_HEIGHT;
  const grad = ctx.createLinearGradient(0, liquidTopY, 0, canvasHeight);
  grad.addColorStop(0, S2S.yellow);
  grad.addColorStop(0.35, S2S.yellowWarm);
  grad.addColorStop(1, S2S.yellowDeep);

  const tooth = 18;
  drawZigzagLiquid(ctx, {
    left: WALL_THICKNESS,
    right: canvasWidth - WALL_THICKNESS,
    topY: liquidTopY,
    bottomY: canvasHeight,
    tooth,
    depth: 10,
    shift: reducedMotion ? 0 : (time * 0.03) % (tooth * 2),
    fill: grad,
    lineWidth: 3,
  });

  for (const b of bubbles) {
    const bY = liquidTopY + b.relY;
    const bX = b.x + Math.sin(b.phase) * 4;
    if (bY < liquidTopY || bY > canvasHeight) continue;
    ctx.fillStyle = `rgba(255, 255, 255, ${b.alpha * 0.8})`;
    ctx.fillRect(bX - b.size / 2, bY - b.size / 2, b.size, b.size);
  }
}

/** A fizzy energy drink that drains as the combo timer runs out. */
export function drawComboGauge(
  ctx: CanvasRenderingContext2D,
  gauge: ComboGauge,
  canvasWidth: number,
  time: number,
  reducedMotion: boolean
) {
  const gW = 24;
  const gH = 150;
  const gX = canvasWidth - WALL_THICKNESS - gW - 10;
  const gY = 54;
  const glass = (dx: number, dy: number, inset: number) => {
    ctx.beginPath();
    ctx.moveTo(gX - 3 + dx + inset, gY + dy + inset);
    ctx.lineTo(gX + gW + 3 + dx - inset, gY + dy + inset);
    ctx.lineTo(gX + gW - 1 + dx - inset, gY + gH + dy - inset);
    ctx.lineTo(gX + 1 + dx + inset, gY + gH + dy - inset);
    ctx.closePath();
  };
  glass(3, 3, 0);
  ctx.fillStyle = S2S.blueDark;
  ctx.fill();
  glass(0, 0, 0);
  ctx.fillStyle = S2S.ink;
  ctx.fill();
  glass(0, 0, 3);
  ctx.fillStyle = S2S.white;
  ctx.fill();

  const level = Math.max(0, Math.min(1, gauge.value / gauge.max));
  if (level > 0) {
    ctx.save();
    glass(0, 0, 3);
    ctx.clip();

    const surfaceY = gY + gH - level * gH;
    const liquid = ctx.createLinearGradient(0, surfaceY, 0, gY + gH);
    liquid.addColorStop(0, S2S.yellow);
    liquid.addColorStop(0.4, S2S.yellowWarm);
    liquid.addColorStop(1, S2S.yellowDeep);

    const tooth = 6;
    drawZigzagLiquid(ctx, {
      left: gX - 6,
      right: gX + gW + 6,
      topY: surfaceY,
      bottomY: gY + gH + 4,
      tooth,
      depth: 3,
      shift: reducedMotion ? 0 : (time * 0.02) % (tooth * 2),
      fill: liquid,
      lineWidth: 2,
    });

    // fizz: bubbles rise through the liquid only
    const bt = reducedMotion ? 0 : time;
    for (let i = 0; i < 10; i++) {
      const speed = 0.02 + (i % 3) * 0.012;
      const by = gY + gH - ((bt * speed + i * 31) % gH);
      if (by < surfaceY + 3) continue;
      const bx = gX + 4 + (((i * 53) % 100) / 100) * (gW - 8) + Math.sin(bt * 0.004 + i) * 1.5;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(bx, by, 1.2 + (i % 3) * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // gloss strip
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(gX + 3, surfaceY + 4, 3, Math.max(0, gY + gH - surfaceY - 8));
    ctx.restore();
  }

  ctx.font = `900 10px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  outlinedText(ctx, 'COMBO', gX + gW / 2, gY - 10, S2S.white, 3);
  if (gauge.comboCount > 0) {
    ctx.font = `900 14px ${FONT_DISPLAY}`;
    outlinedText(ctx, `x${gauge.comboCount}`, gX + gW / 2, gY + gH + 18, S2S.yellow, 4);
  }

  if (gauge.displayTimer > 0 && gauge.labelText) {
    ctx.save();
    ctx.translate(canvasWidth / 2, 86);
    ctx.rotate((-3 * Math.PI) / 180);
    ctx.font = `900 28px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    outlinedText(ctx, gauge.labelText.toUpperCase(), 0, 0, S2S.yellow, 5);
    ctx.restore();
  }
}

/** Advances every popup and draws it; faded ones are removed in place. */
export function drawComboPopups(
  ctx: CanvasRenderingContext2D,
  popups: ComboPopup[],
  visualScale: number
) {
  for (let i = popups.length - 1; i >= 0; i--) {
    const popup = popups[i];
    popup.y -= 1.2 * visualScale;
    popup.alpha -= 0.018 * visualScale;
    popup.scale = Math.max(1, popup.scale - 0.02 * visualScale);

    if (popup.alpha <= 0) {
      popups.splice(i, 1);
      continue;
    }

    ctx.save();
    ctx.globalAlpha = popup.alpha;
    ctx.translate(popup.x, popup.y);
    ctx.rotate((-3 * Math.PI) / 180);
    ctx.scale(popup.scale, popup.scale);
    ctx.font = `900 20px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    outlinedText(ctx, popup.text.toUpperCase(), 0, 0, popup.color || S2S.yellow, 4);
    ctx.restore();
  }
}

export function drawPauseOverlay(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number
) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  ctx.save();
  ctx.translate(canvasWidth / 2, canvasHeight / 2 - 15);
  ctx.rotate((-3 * Math.PI) / 180);
  ctx.font = `900 40px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  outlinedText(ctx, 'PAUZIRANO', 0, 0, S2S.yellow, 6);
  ctx.restore();
}

export function drawDebugOverlay(ctx: CanvasRenderingContext2D, info: DebugInfo) {
  const lines = [
    `vx ${info.velocityX.toFixed(1)} (${(info.velocityX / 60).toFixed(2)} f)`,
    `vy ${info.velocityY.toFixed(1)} (${(info.velocityY / 60).toFixed(2)} f)`,
    `grounded ${info.grounded ? 'yes' : 'no'}`,
    `combo ${info.combo}  timer ${info.comboTimer.toFixed(2)}s`,
    `platform ${info.currentPlatform ?? '-'}`,
    `cameraY ${info.cameraY.toFixed(1)}`,
    `platforms ${info.activePlatforms}`,
  ];
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.fillRect(22, 44, 220, 128);
  ctx.fillStyle = S2S.yellow;
  ctx.font = `700 11px ${FONT_BODY}`;
  ctx.textAlign = 'left';
  lines.forEach((line, i) => {
    ctx.fillText(line, 30, 64 + i * 16);
  });
  ctx.restore();
}
