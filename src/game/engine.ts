import {
  FIXED_DT,
  GAME,
  GROUND_Y,
  LIQUID_HEIGHT,
  PLAYER_SIZE,
  SIM_VIEW,
  jumpImpulse,
  springImpulse,
} from './config';
import { makeRng, type Rng } from './rng';
import { updateCamera } from './camera';
import { comboGaugeValue, emptyCombo, tickCombo } from './combo';
import { resolvePlatformLandings, resolveWallCollision } from './collision';
import { createEventQueue, type GameEvent } from './events';
import {
  applyJump,
  integratePlayer,
  updateFlip,
  updateHorizontalMovement,
  updateVerticalMovement,
} from './player';
import { ensurePlatformsAhead, recyclePlatforms, spawnInitialPlatforms } from './platforms';
import type {
  ComboGauge,
  ComboState,
  DebugInfo,
  InputState,
  PlayerState,
  Platform,
} from './types';

function emptyGauge(): ComboGauge {
  return {
    value: 0,
    max: 100,
    comboCount: 0,
    labelText: '',
    displayTimer: 0,
  };
}

function createPlayer(avatar: string, desktopStart: boolean): PlayerState {
  const y = GROUND_Y - PLAYER_SIZE;
  return {
    x: 220,
    y,
    prevX: 220,
    prevY: y,
    width: PLAYER_SIZE,
    height: PLAYER_SIZE,
    vx: 0,
    vy: desktopStart ? 0 : jumpImpulse(0),
    isGrounded: desktopStart,
    facingRight: true,
    isRocketFlying: false,
    rotation: 0,
    isFlipping: false,
    flipRate: GAME.VISUAL.flipDegPerFrame,
    glowTier: 0,
    avatar,
    touchingWall: false,
    lastWallSide: null,
    lastScoredWallSide: null,
    wallHitCooldown: 0,
  };
}

export class GameWorld {
  player: PlayerState;
  platforms: Platform[] = [];
  cameraY = 0;
  score = 0;
  maxFloorReached = 0;
  maxCombo = 0;
  combo: ComboState = emptyCombo();
  comboGauge: ComboGauge = emptyGauge();
  rocketFlightTimer = 0;
  timeElapsed = 0;
  lastLandedFloor = 0;
  nextFloor = 1;
  private avatar: string;
  private restingPlat: Platform | null = null;
  private jumpBuffer = 0;
  private prevJumpHeld = false;
  private queue = createEventQueue();
  private rng: Rng = makeRng(0);

  constructor(avatar = 'default') {
    this.avatar = avatar;
    this.player = createPlayer(avatar, true);
  }

  /** `seed` decides the platform layout; the server issues it per run (see start-run). */
  reset(opts: { avatar?: string; desktopStart: boolean; seed: number }) {
    this.avatar = opts.avatar || this.avatar;
    this.rng = makeRng(opts.seed);
    this.platforms = spawnInitialPlatforms(this.rng);
    this.nextFloor = GAME.PLATFORM.generationDistance + 1;
    this.player = createPlayer(this.avatar, opts.desktopStart);
    this.cameraY = 0;
    this.score = 0;
    this.maxFloorReached = 0;
    this.maxCombo = 0;
    this.combo = emptyCombo();
    this.comboGauge = emptyGauge();
    this.rocketFlightTimer = 0;
    this.timeElapsed = 0;
    this.lastLandedFloor = 0;
    this.restingPlat = null;
    this.jumpBuffer = 0;
    this.prevJumpHeld = false;
    this.queue.drain();
  }

  setAvatar(avatar: string) {
    this.avatar = avatar;
    this.player.avatar = avatar;
  }

  /**
   * Advances the world by exactly one fixed step. Deliberately takes no dt or view
   * size: both are constants (FIXED_DT, SIM_VIEW), so a run depends only on the seed,
   * the start mode and the inputs, which is what the server replays.
   */
  step(input: InputState): GameEvent[] {
    const dt = FIXED_DT;
    const view = SIM_VIEW;
    this.queue.drain();
    this.timeElapsed += dt;

    if (input.jump && !this.prevJumpHeld) this.jumpBuffer = GAME.PLAYER.jumpBufferTime;
    this.prevJumpHeld = input.jump;
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);

    if (this.rocketFlightTimer > 0) {
      this.rocketFlightTimer = Math.max(0, this.rocketFlightTimer - dt);
    }

    updateHorizontalMovement(this.player, input, dt);
    updateVerticalMovement(this.player, this.rocketFlightTimer, dt);
    updateFlip(this.player, dt);
    integratePlayer(this.player, dt);

    this.score += resolveWallCollision(
      this.player,
      this.combo,
      view,
      dt,
      this.queue.events
    );
    if (this.combo.best > this.maxCombo) this.maxCombo = this.combo.best;

    const landed = resolvePlatformLandings(
      this.player,
      this.platforms,
      this.rocketFlightTimer
    );
    if (landed) {
      const isNewLanding = this.restingPlat !== landed;
      this.restingPlat = landed;
      const launched = isNewLanding ? this.handleLanding(landed) : false;
      if (!launched) {
        if (input.autoJump) {
          this.triggerJump(landed.type !== 'vanishing');
        } else if (this.jumpBuffer > 0) {
          this.jumpBuffer = 0;
          this.triggerJump(landed.type !== 'vanishing');
        }
      }
      if (landed.type === 'vanishing' && !landed.isCracked) {
        if (!this.player.isGrounded) {
          this.vanishPlatform(landed);
        } else {
          landed.vanishTimer = (landed.vanishTimer ?? GAME.PLATFORM.vanishDelay) - dt;
          if (landed.vanishTimer <= 0) this.vanishPlatform(landed);
        }
      }
      // Without autojump the `normalMaxLands` rule above never fires (a player who doesn't
      // jump only lands once), so idle standing on a tile counts down to the same crumble.
      if (
        !input.autoJump &&
        this.player.isGrounded &&
        landed.type === 'normal' &&
        landed.floor !== 0 &&
        !landed.isCrumbling
      ) {
        landed.standTime += dt;
        if (landed.standTime >= GAME.PLATFORM.manualIdleLifetime) {
          this.crumbleFloorAndBelow(landed);
        }
      }
    } else {
      this.restingPlat = null;
    }

    if (this.timeElapsed >= GAME.PLATFORM.groundLifetime) {
      const ground = this.platforms.find((p) => p.floor === 0);
      if (ground && !ground.isCrumbling) {
        this.queue.push({ type: 'platformBreak' });
        ground.isCrumbling = true;
        ground.crumbleTimer = GAME.PLATFORM.crumbleDuration;
      }
    }

    tickCombo(this.combo, dt);

    this.syncComboGauge();

    this.nextFloor = ensurePlatformsAhead(this.platforms, this.player, this.nextFloor, this.rng);
    this.cameraY = updateCamera(this.cameraY, this.player, view.height);

    const liquidTopWorld = this.cameraY + view.height - LIQUID_HEIGHT;
    let deathQueued = false;
    this.platforms = recyclePlatforms(
      this.platforms,
      this.cameraY,
      view.height,
      liquidTopWorld,
      (plat) => {
        this.queue.push({ type: 'crumble', x: plat.x + plat.width / 2, y: plat.y });
      },
      (plat) => {
        if (
          this.player.isGrounded &&
          this.player.x + this.player.width > plat.x &&
          this.player.x < plat.x + plat.width &&
          Math.abs(this.player.y + this.player.height - plat.y) < 4
        ) {
          deathQueued = true;
        }
      }
    );

    if (deathQueued || this.player.y + this.player.height * 0.45 > liquidTopWorld) {
      this.queue.push({ type: 'death' });
    }

    return this.queue.drain();
  }

  getDebugInfo(): DebugInfo {
    const under = this.platforms.find(
      (plat) =>
        this.player.x + this.player.width > plat.x &&
        this.player.x < plat.x + plat.width &&
        Math.abs(this.player.y + this.player.height - plat.y) < 8
    );
    return {
      velocityX: this.player.vx,
      velocityY: this.player.vy,
      grounded: this.player.isGrounded,
      combo: this.combo.count,
      comboTimer: this.combo.timer,
      currentPlatform: under?.floor ?? this.lastLandedFloor,
      cameraY: this.cameraY,
      activePlatforms: this.platforms.length,
    };
  }

  private handleLanding(plat: Platform): boolean {
    if (plat.floor > this.lastLandedFloor) {
      this.score += 10;
    }
    this.lastLandedFloor = plat.floor;
    if (plat.floor > this.maxFloorReached) {
      this.maxFloorReached = plat.floor;
    }

    if (plat.type === 'normal' && plat.floor !== 0) {
      plat.landCount += 1;
      if (plat.landCount >= GAME.PLATFORM.normalMaxLands && !plat.isCrumbling) {
        this.crumbleFloorAndBelow(plat);
      }
    }

    if (plat.type === 'rocket') {
      this.score += GAME.ROCKET.score;
      this.rocketFlightTimer = GAME.ROCKET.duration;
      this.player.vy = GAME.ROCKET.launchSpeed;
      this.player.isGrounded = false;
      this.player.isFlipping = true;
      this.player.flipRate = GAME.VISUAL.flipDegFast;
      this.player.glowTier = 2;
      this.queue.push({ type: 'rocket', x: plat.x + plat.width / 2, y: plat.y });
      return true;
    }

    if (plat.type === 'spring') {
      this.player.vy = springImpulse(Math.abs(this.player.vx));
      this.player.isGrounded = false;
      const strong =
        (this.player.vy * this.player.vy) / (2 * GAME.PLAYER.gravity) >= GAME.SPRING.strongHeight;
      this.player.isFlipping = true;
      this.player.flipRate = strong ? GAME.VISUAL.flipDegFast : GAME.VISUAL.flipDegPerFrame;
      this.player.glowTier = strong ? 2 : 1;
      this.queue.push({ type: 'spring', x: this.player.x + this.player.width / 2, y: plat.y });
      return true;
    }

    return false;
  }

  private crumbleFloorAndBelow(plat: Platform) {
    this.queue.push({ type: 'platformBreak' });
    for (const below of this.platforms) {
      if (below.floor <= plat.floor && !below.isCrumbling) {
        below.isCrumbling = true;
        below.crumbleTimer = GAME.PLATFORM.crumbleDuration;
      }
    }
  }

  private vanishPlatform(plat: Platform) {
    plat.isCracked = true;
    this.queue.push({
      type: 'vanish',
      x: plat.x + plat.width / 2,
      y: this.player.y + this.player.height,
      width: plat.width,
    });
  }

  private triggerJump(withParticles: boolean) {
    const jump = applyJump(this.player, withParticles);
    this.queue.push({
      type: 'jump',
      superJump: jump.superJump,
      speedAbs: jump.speedAbs,
      comboCount: this.combo.count,
      withParticles,
    });
  }

  private syncComboGauge() {
    const gauge = this.comboGauge;
    gauge.value = comboGaugeValue(this.combo);
    gauge.comboCount = this.combo.count;
    gauge.max = 100;
    if (gauge.displayTimer > 0) gauge.displayTimer -= 1;
  }

  noteComboLabel(label: string) {
    this.comboGauge.labelText = label;
    this.comboGauge.displayTimer = GAME.VISUAL.comboLabelFrames;
  }
}

export function estimateFloorY(floor: number) {
  const avgGap = (GAME.PLATFORM.minVerticalGap + GAME.PLATFORM.maxVerticalGap) / 2;
  return GROUND_Y - floor * avgGap;
}
