import React, { useEffect, useRef, useState } from 'react';
import { sound } from '../lib/audio';
import { getIsDesktopPlayfield } from '../lib/device';
import { useAutoJump } from '../lib/prefs';
import { User } from '../types';
import { SkinAvatar } from './SkinAvatar';
import { Brand } from './Brand';
import { getSkin, getSkinImage, preloadSkins } from '../lib/skins';
import { drawPlatform, preloadPlatformSprites } from '../lib/platformSprites';
import { altitude01, drawBackground, drawWalls, initBackground } from '../lib/background';
import { S2S, FONT_DISPLAY, FONT_BODY } from '../theme';
import { Volume2, VolumeX, Pause, Play, Zap, Home, ChevronLeft, ChevronRight, Compass } from 'lucide-react';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  FIXED_DT,
  GAME,
  LIQUID_HEIGHT,
  MAX_PHYSICS_STEPS,
  TILE_SIZE,
  WALL_THICKNESS,
  GameWorld,
  estimateFloorY,
  type GameEvent,
  type PlatformType,
} from '../game';

export type { PlatformType };

const TILT_DEADZONE = 0.09;
const TILT_FULL_GAMMA = 22;

export { getIsDesktopPlayfield };

interface IcyTowerCanvasProps {
  user: User | null;
  globalTopScore: number;
  globalTopUser: string;
  autoStart?: boolean;
  onGameStart?: () => void;
  onGameOver: (score: number, maxFloor: number, maxCombo: number) => void;
  onExitToMenu?: () => void;
}

interface Particle {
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

interface ToxicBubble {
  x: number;
  relY: number;
  size: number;
  phase: number;
  alpha: number;
}

interface ComboPopup {
  id: number;
  text: string;
  score: number;
  x: number;
  y: number;
  alpha: number;
  scale: number;
  color?: string;
}

export const IcyTowerCanvas: React.FC<IcyTowerCanvasProps> = ({
  user,
  globalTopScore,
  globalTopUser,
  autoStart = false,
  onGameStart,
  onGameOver,
  onExitToMenu,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Audio state
  const [isMuted, setIsMuted] = useState(sound.getMuted());

  // Game flow state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [currentScore, setCurrentScore] = useState(0);
  const [currentFloor, setCurrentFloor] = useState(0);

  // Mobile control touch & tilt flags
  const touchLeftRef = useRef(false);
  const touchRightRef = useRef(false);
  const tiltAngleRef = useRef(0);
  const [tiltEnabled, setTiltEnabled] = useState(false);
  const tiltEnabledRef = useRef(false);
  const [heldDir, setHeldDir] = useState<'left' | 'right' | null>(null);
  const [isDesktop, setIsDesktop] = useState(() => getIsDesktopPlayfield());
  const isDesktopRef = useRef(getIsDesktopPlayfield());
  const [autoJump, setAutoJumpPref] = useAutoJump();
  const autoJumpRef = useRef(autoJump);
  autoJumpRef.current = autoJump;
  const toggleAutoJump = () => setAutoJumpPref(!autoJumpRef.current);
  const toggleAutoJumpRef = useRef(toggleAutoJump);
  toggleAutoJumpRef.current = toggleAutoJump;

  // Refs for game loop state
  const gameStateRef = useRef({
    isPlaying: false,
    isPaused: false,
  });
  const worldRef = useRef(new GameWorld(user?.avatar || 'default'));
  const debugRef = useRef(
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('debug') === '1'
  );
  const canvasSizeRef = useRef({ width: CANVAS_WIDTH, height: CANVAS_HEIGHT });
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (user?.avatar) {
      worldRef.current.setAvatar(user.avatar);
    }
  }, [user]);

  const particlesRef = useRef<Particle[]>([]);
  const comboPopupsRef = useRef<ComboPopup[]>([]);
  const toxicBubblesRef = useRef<ToxicBubble[]>([]);
  const keysRef = useRef<Record<string, boolean>>({});
  if (typeof Image !== 'undefined') {
    preloadPlatformSprites();
    preloadSkins();
    initBackground();
  }

  const initBubbles = () => {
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
    toxicBubblesRef.current = bubbles;
  };

  // Spawn particles
  const addParticles = (
    x: number,
    y: number,
    color: string,
    count: number = 8,
    isRocket: boolean = false,
    isShards: boolean = false
  ) => {
    const room = Math.max(0, 70 - particlesRef.current.length);
    const spawn = Math.min(count, room);
    for (let i = 0; i < spawn; i++) {
      particlesRef.current.push({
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
  };

  // Trigger combo & bonus popup
  const triggerComboPopup = (
    text: string,
    bonusScore: number,
    x: number,
    y: number,
    color: string = '#facc15'
  ) => {
    comboPopupsRef.current.push({
      id: Date.now() + Math.random(),
      text,
      score: bonusScore,
      x: Math.max(120, Math.min(360, x)),
      y: y - 20,
      alpha: 1.0,
      scale: 1.45,
      color,
    });
  };

  // Start game
  const startGame = () => {
    initBubbles();
    particlesRef.current = [];
    comboPopupsRef.current = [];
    worldRef.current.reset({
      avatar: user?.avatar || 'default',
      desktopStart: isDesktopRef.current,
    });
    gameStateRef.current.isPlaying = true;
    gameStateRef.current.isPaused = false;
    setIsPlaying(true);
    setIsPaused(false);
    setCurrentScore(0);
    setCurrentFloor(0);
    if (onGameStart) {
      onGameStart();
    }
  };

  // Sound toggle
  const toggleMute = () => {
    const nextMuted = !isMuted;
    sound.setMuted(nextMuted);
    setIsMuted(nextMuted);
  };

  const toggleTilt = async () => {
    if (tiltEnabled) {
      tiltEnabledRef.current = false;
      tiltAngleRef.current = 0;
      setTiltEnabled(false);
      return;
    }

    const orientation = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {
      requestPermission?: () => Promise<string>;
    };
    if (typeof orientation.requestPermission === 'function') {
      try {
        const permission = await orientation.requestPermission();
        if (permission !== 'granted') return;
      } catch {
        return;
      }
    }

    tiltEnabledRef.current = true;
    setTiltEnabled(true);
  };

  const holdDir = (side: 'left' | 'right', down: boolean) => {
    if (side === 'left') {
      touchLeftRef.current = down;
      if (down) touchRightRef.current = false;
    } else {
      touchRightRef.current = down;
      if (down) touchLeftRef.current = false;
    }
    setHeldDir((current) => {
      if (down) return side;
      if (current === side) return null;
      return current;
    });
  };

  // Auto start when autoStart prop is true
  useEffect(() => {
    if (autoStart) {
      startGame();
    }
  }, [autoStart]);

  useEffect(() => {
    const updateDesktop = () => {
      const next = getIsDesktopPlayfield();
      isDesktopRef.current = next;
      setIsDesktop(next);
    };
    updateDesktop();
    window.addEventListener('resize', updateDesktop);
    return () => window.removeEventListener('resize', updateDesktop);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    const applySize = () => {
      const rect = stage.getBoundingClientRect();
      const viewW = Math.max(1, rect.width);
      const viewH = Math.max(1, rect.height);
      const displayAspect = viewW / viewH;
      const baseAspect = CANVAS_WIDTH / CANVAS_HEIGHT;
      let nextHeight = CANVAS_HEIGHT;
      // Phones are taller than 3:4 — grow the world view so the canvas fills the screen.
      if (!isDesktopRef.current && displayAspect < baseAspect) {
        nextHeight = Math.round(CANVAS_WIDTH / displayAspect);
      }
      canvas.width = CANVAS_WIDTH;
      canvas.height = nextHeight;
      canvasSizeRef.current = { width: CANVAS_WIDTH, height: nextHeight };
    };

    applySize();
    const observer = new ResizeObserver(applySize);
    observer.observe(stage);
    window.addEventListener('orientationchange', applySize);
    return () => {
      observer.disconnect();
      window.removeEventListener('orientationchange', applySize);
    };
  }, [isDesktop]);

  useEffect(() => {
    if (!tiltEnabled) {
      tiltAngleRef.current = 0;
      return;
    }
    if (!window.DeviceOrientationEvent) return;

    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.gamma !== null && e.gamma !== undefined) {
        const normalized = Math.max(-1, Math.min(1, e.gamma / TILT_FULL_GAMMA));
        tiltAngleRef.current = normalized;
      }
    };

    window.addEventListener('deviceorientation', handleOrientation);
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, [tiltEnabled]);

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;

      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }

      if (e.code === 'KeyP') {
        if (gameStateRef.current.isPlaying) {
          setIsPaused((prev) => !prev);
          gameStateRef.current.isPaused = !gameStateRef.current.isPaused;
        }
      }

      if (e.code === 'KeyR' && !gameStateRef.current.isPlaying) {
        startGame();
      }

      if (e.code === 'KeyF') {
        debugRef.current = !debugRef.current;
      }

      if (e.code === 'KeyJ' && !e.repeat && isDesktopRef.current) {
        toggleAutoJumpRef.current();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Main Canvas Render & Physics Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let lastTime = performance.now();
    let lastHudMs = 0;
    let physicsAccumulator = 0;

    const handleGameEvent = (event: GameEvent, world: GameWorld) => {
      const player = world.player;
      switch (event.type) {
        case 'jump': {
          if (event.superJump) {
            sound.playSuperJump(event.comboCount);
            if (event.withParticles) {
              addParticles(player.x + player.width / 2, player.y + player.height, S2S.yellow, 14);
            }
          } else {
            sound.playJump(Math.min(1, event.speedAbs / GAME.PLAYER.maxSpeed));
            if (event.withParticles) {
              addParticles(player.x + player.width / 2, player.y + player.height, S2S.white, 7);
            }
          }
          break;
        }
        case 'wallHit': {
          sound.playWallBounce();
          if (!event.scored) {
            addParticles(event.x, event.y, S2S.white, 4);
            break;
          }
          addParticles(event.x, event.y, S2S.yellow, 8);
          world.noteComboLabel(`${event.label} x${event.comboCount}`);
          triggerComboPopup(
            `${event.label} +${event.scoreAdded}`,
            event.scoreAdded,
            player.x,
            player.y - world.cameraY
          );
          if (event.comboCount >= 2) {
            sound.playCombo(event.comboCount);
          }
          break;
        }
        case 'rocket': {
          sound.playRocketLaunch();
          addParticles(event.x, event.y, S2S.yellow, 8, true);
          addParticles(event.x, event.y, S2S.white, 6, true);
          addParticles(event.x, event.y, S2S.blue, 6, true);
          triggerComboPopup('NITRO! +2000', 2000, player.x, player.y - world.cameraY, S2S.yellow);
          break;
        }
        case 'spring': {
          sound.playSuperJump(3);
          addParticles(event.x, event.y, S2S.yellow, 16);
          triggerComboPopup('SUPER JUMP!', 300, player.x, player.y - world.cameraY, S2S.yellow);
          break;
        }
        case 'vanish': {
          sound.playPlatformBreak();
          addParticles(event.x, event.y, S2S.white, 12, false, true);
          addParticles(event.x - event.width * 0.25, event.y, S2S.blueDark, 8, false, true);
          addParticles(event.x + event.width * 0.25, event.y, S2S.ink, 8, false, true);
          break;
        }
        case 'crumble':
          addParticles(event.x, event.y, S2S.white, 10, false, true);
          break;
        case 'platformBreak':
          sound.playPlatformBreak();
          break;
        case 'death':
          gameStateRef.current.isPlaying = false;
          setIsPlaying(false);
          sound.playGameOver();
          onGameOver(world.score, world.maxFloorReached, world.maxCombo);
          break;
        default:
          break;
      }
    };

    const loop = (time: number) => {
      const frameDt = Math.min((time - lastTime) / 1000, 0.1);
      lastTime = time;

      const flow = gameStateRef.current;
      const world = worldRef.current;
      const canvasWidth = canvasSizeRef.current.width;
      const canvasHeight = canvasSizeRef.current.height;

      if (flow.isPlaying && !flow.isPaused) {
        physicsAccumulator += frameDt;
      } else {
        physicsAccumulator = 0;
      }

      let physicsSteps = 0;
      while (
        flow.isPlaying &&
        !flow.isPaused &&
        physicsAccumulator >= FIXED_DT &&
        physicsSteps < MAX_PHYSICS_STEPS
      ) {
        physicsAccumulator -= FIXED_DT;
        physicsSteps += 1;

        const events = world.step(
          {
            left: keysRef.current['ArrowLeft'] || keysRef.current['KeyA'] || touchLeftRef.current,
            right: keysRef.current['ArrowRight'] || keysRef.current['KeyD'] || touchRightRef.current,
            tilt: tiltEnabledRef.current ? tiltAngleRef.current : 0,
            tiltEnabled: tiltEnabledRef.current,
            jump:
              !!keysRef.current['Space'] ||
              !!keysRef.current['KeyW'] ||
              !!keysRef.current['ArrowUp'],
            autoJump: !isDesktopRef.current || autoJumpRef.current,
          },
          FIXED_DT,
          { width: canvasWidth, height: canvasHeight }
        );

        for (const event of events) {
          handleGameEvent(event, world);
        }

        if (world.player.isRocketFlying) {
          const p = world.player;
          addParticles(p.x + 8, p.y + p.height, S2S.yellow, 2, true);
          addParticles(p.x + p.width - 8, p.y + p.height, S2S.white, 2, true);
          addParticles(p.x + p.width / 2, p.y + p.height + 4, S2S.yellow, 2, true);
        }
      }
      if (physicsSteps >= MAX_PHYSICS_STEPS) {
        physicsAccumulator = 0;
      }

      if (physicsSteps > 0 && time - lastHudMs > 80) {
        lastHudMs = time;
        setCurrentScore(Math.round(world.score));
        setCurrentFloor(world.maxFloorReached);
      }

      const visualScale = Math.min(frameDt * 60, 2.5);
      const player = world.player;
      const state = world;

      // 2. RENDER CANVAS GRAPHICS
      ctx.clearRect(0, 0, canvasWidth, canvasHeight);

      // Background: blue paper that darkens to black as the climb progresses
      const alt = altitude01(world.maxFloorReached);
      const reducedMotion =
        typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const wallStyle = drawBackground(ctx, canvasWidth, canvasHeight, state.cameraY, alt, time, reducedMotion);
      drawWalls(ctx, canvasWidth, canvasHeight, WALL_THICKNESS, wallStyle.color);

      // Save context for camera transformation
      ctx.save();
      ctx.translate(0, -state.cameraY);

      // TARGET RECORD MARKERS
      const drawChip = (text: string, x: number, y: number, fill: string, color: string) => {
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
      };

      if (user && user.maxFloor > 0) {
        const pbY = estimateFloorY(user.maxFloor);
        ctx.strokeStyle = S2S.white;
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 4]);
        ctx.beginPath();
        ctx.moveTo(18, pbY);
        ctx.lineTo(canvasWidth - 18, pbY);
        ctx.stroke();
        ctx.setLineDash([]);
        drawChip(`Lični rekord: L${user.maxFloor}`, 26, pbY - 8, S2S.blue, S2S.white);
      }

      if (globalTopScore > 0) {
        const topFloorApprox = Math.round(globalTopScore / 170);
        const topY = estimateFloorY(topFloorApprox);
        ctx.strokeStyle = S2S.yellow;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(18, topY);
        ctx.lineTo(canvasWidth - 18, topY);
        ctx.stroke();
        ctx.setLineDash([]);
        drawChip(`Top #1 (${globalTopUser}): L${topFloorApprox}`, canvasWidth - 230, topY - 8, S2S.yellow, S2S.ink);
      }

      // DRAW PLATFORMS (cap | filler | emblem | filler | cap, never squashed)
      for (const plat of world.platforms) {
        if (plat.isCracked) continue;
        if (plat.y < state.cameraY - TILE_SIZE * 2 || plat.y > state.cameraY + canvasHeight + TILE_SIZE) continue;

        const pulse = Math.sin(time * 0.008 + (plat.pulsePhase || 0)) * 0.5 + 0.5;
        const crumblingBlink = plat.isCrumbling && Math.floor(plat.crumbleTimer / 4) % 2 === 0;

        ctx.save();
        if (plat.isCrumbling) {
          ctx.globalAlpha = crumblingBlink ? 0.35 : 0.9;
        } else if (plat.vanishTimer !== undefined) {
          ctx.globalAlpha = Math.floor(plat.vanishTimer * 30) % 2 === 0 ? 0.45 : 0.9;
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

      // DRAW PARTICLES & SHARDS
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const p = particlesRef.current[i];
        p.x += p.vx * visualScale;
        p.y += p.vy * visualScale;
        if (p.rotation !== undefined && p.vRot !== undefined) {
          p.rotation += p.vRot * visualScale;
        }
        p.alpha -= (p.isRocketTrail ? 0.045 : p.isShard ? 0.025 : 0.03) * visualScale;

        if (p.alpha <= 0) {
          particlesRef.current.splice(i, 1);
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

      // DRAW PLAYER SKIN
      const p = player;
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

      ctx.restore(); // player sprite

      ctx.restore(); // camera

      const outlinedText = (text: string, x: number, y: number, fill: string, strokeW = 4) => {
        ctx.lineJoin = 'round';
        ctx.lineWidth = strokeW;
        ctx.strokeStyle = S2S.ink;
        ctx.strokeText(text, x, y);
        ctx.fillStyle = fill;
        ctx.fillText(text, x, y);
      };

      // DEATH TIDE: yellow mass with a black zigzag edge
      const liquidTopY = canvasHeight - LIQUID_HEIGHT;
      const liquidGrad = ctx.createLinearGradient(0, liquidTopY, 0, canvasHeight);
      liquidGrad.addColorStop(0, S2S.yellow);
      liquidGrad.addColorStop(0.35, S2S.yellowWarm);
      liquidGrad.addColorStop(1, S2S.yellowDeep);
      ctx.fillStyle = liquidGrad;

      const tooth = 18;
      const depth = 10;
      const shift = reducedMotion ? 0 : (time * 0.03) % (tooth * 2);
      const clampX = (x: number) => Math.max(WALL_THICKNESS, Math.min(canvasWidth - WALL_THICKNESS, x));
      ctx.beginPath();
      ctx.moveTo(WALL_THICKNESS, canvasHeight);
      ctx.lineTo(WALL_THICKNESS, liquidTopY);
      for (let i = -2; i * tooth <= canvasWidth + tooth * 2; i++) {
        const tx = WALL_THICKNESS + i * tooth + shift;
        const ty = liquidTopY + (Math.abs(i) % 2 === 0 ? -depth : 0);
        ctx.lineTo(clampX(tx), ty);
      }
      ctx.lineTo(canvasWidth - WALL_THICKNESS, canvasHeight);
      ctx.closePath();
      ctx.fill();
      ctx.lineJoin = 'miter';
      ctx.lineWidth = 3;
      ctx.strokeStyle = S2S.ink;
      ctx.stroke();

      for (const b of toxicBubblesRef.current) {
        const bY = liquidTopY + b.relY;
        const bX = b.x + Math.sin(b.phase) * 4;
        if (bY < liquidTopY || bY > canvasHeight) continue;
        ctx.fillStyle = `rgba(255, 255, 255, ${b.alpha * 0.8})`;
        ctx.fillRect(bX - b.size / 2, bY - b.size / 2, b.size, b.size);
      }

      // COMBO GAUGE: a fizzy energy drink that drains as the combo timer runs out
      const overlayGauge = state.comboGauge;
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

      const level = Math.max(0, Math.min(1, overlayGauge.value / overlayGauge.max));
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
        const shift = reducedMotion ? 0 : (time * 0.02) % (tooth * 2);
        ctx.beginPath();
        ctx.moveTo(gX - 6, gY + gH + 4);
        ctx.lineTo(gX - 6, surfaceY);
        for (let i = -2; gX - 6 + i * tooth <= gX + gW + 6 + tooth * 2; i++) {
          const tx = gX - 6 + i * tooth + shift;
          const ty = surfaceY + (Math.abs(i) % 2 === 0 ? -3 : 0);
          ctx.lineTo(tx, ty);
        }
        ctx.lineTo(gX + gW + 6, gY + gH + 4);
        ctx.closePath();
        ctx.fillStyle = liquid;
        ctx.fill();
        ctx.lineJoin = 'miter';
        ctx.lineWidth = 2;
        ctx.strokeStyle = S2S.ink;
        ctx.stroke();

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
      outlinedText('COMBO', gX + gW / 2, gY - 10, S2S.white, 3);
      if (overlayGauge.comboCount > 0) {
        ctx.font = `900 14px ${FONT_DISPLAY}`;
        outlinedText(`x${overlayGauge.comboCount}`, gX + gW / 2, gY + gH + 18, S2S.yellow, 4);
      }

      if (overlayGauge.displayTimer > 0 && overlayGauge.labelText) {
        ctx.save();
        ctx.translate(canvasWidth / 2, 86);
        ctx.rotate((-3 * Math.PI) / 180);
        ctx.font = `900 28px ${FONT_DISPLAY}`;
        ctx.textAlign = 'center';
        outlinedText(overlayGauge.labelText.toUpperCase(), 0, 0, S2S.yellow, 5);
        ctx.restore();
      }

      // COMBO POPUPS
      for (let i = comboPopupsRef.current.length - 1; i >= 0; i--) {
        const popup = comboPopupsRef.current[i];
        popup.y -= 1.2 * visualScale;
        popup.alpha -= 0.018 * visualScale;
        popup.scale = Math.max(1, popup.scale - 0.02 * visualScale);

        if (popup.alpha <= 0) {
          comboPopupsRef.current.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = popup.alpha;
        ctx.translate(popup.x, popup.y);
        ctx.rotate((-3 * Math.PI) / 180);
        ctx.scale(popup.scale, popup.scale);
        ctx.font = `900 20px ${FONT_DISPLAY}`;
        ctx.textAlign = 'center';
        outlinedText(popup.text.toUpperCase(), 0, 0, popup.color || S2S.yellow, 4);
        ctx.restore();
      }

      // PAUSE OVERLAY
      if (flow.isPaused) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.fillRect(0, 0, canvasWidth, canvasHeight);

        ctx.save();
        ctx.translate(canvasWidth / 2, canvasHeight / 2 - 15);
        ctx.rotate((-3 * Math.PI) / 180);
        ctx.font = `900 40px ${FONT_DISPLAY}`;
        ctx.textAlign = 'center';
        outlinedText('PAUZIRANO', 0, 0, S2S.yellow, 6);
        ctx.restore();
      }

      if (debugRef.current) {
        const info = world.getDebugInfo();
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

      animationFrameId = requestAnimationFrame(loop);
    };

    animationFrameId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [onGameOver, user, globalTopScore, globalTopUser]);

  const iconBtn =
    'p-2 sm:p-2.5 bg-white text-s2s-ink border-[3px] border-s2s-ink shadow-[3px_3px_0_var(--color-s2s-blue-dark)] hover:bg-s2s-yellow transition-colors active:translate-x-[2px] active:translate-y-[2px] active:shadow-none s2s-focus flex items-center gap-1';

  const dpadBtn =
    'pointer-events-auto s2s-plate s2s-plate--k h-[4.75rem] w-[4.75rem] select-none touch-none [--plate-bg:var(--color-s2s-yellow)]';

  const dpadPress = (active: boolean): React.CSSProperties => ({
    transform: active ? 'scale(0.9)' : 'scale(1)',
    transition: 'transform 70ms ease-out',
  });

  return (
    <div className="flex flex-col w-full h-full min-h-0 min-w-0 overflow-hidden bg-s2s-blue font-body">
      {/* Game Header Stats Bar */}
      <div className="w-full bg-s2s-blue border-b-[3px] border-s2s-ink px-2 py-2 sm:px-4 sm:py-2.5 flex items-center justify-between gap-2 min-w-0 text-white shrink-0 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="s2s-plate s2s-tilt-a">
            <div className="s2s-plate-in px-3 py-1 sm:px-4 sm:py-1.5">
              <span className="text-[9px] sm:text-[10px] text-s2s-blue block font-display font-black uppercase tracking-wider">REZULTAT</span>
              <span className="text-base sm:text-xl font-display font-black tracking-tight tabular-nums">{currentScore}</span>
            </div>
          </div>

          <div className="s2s-plate s2s-plate--y s2s-tilt-b">
            <div className="s2s-plate-in px-3 py-1 sm:px-4 sm:py-1.5">
              <span className="text-[9px] sm:text-[10px] text-s2s-blue block font-display font-black uppercase tracking-wider">SPRAT</span>
              <span className="text-base sm:text-xl font-display font-black tracking-tight">{currentFloor}</span>
            </div>
          </div>
        </div>

        {/* Game Controls */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {onExitToMenu && (
            <button onClick={onExitToMenu} className={iconBtn} title="Povratak u glavni meni">
              <Home className="w-4 h-4" strokeWidth={3} />
              <span className="text-xs font-display font-black uppercase hidden sm:inline">Meni</span>
            </button>
          )}

          <button onClick={toggleMute} className={iconBtn} title={isMuted ? 'Uključi Zvuk' : 'Isključi Zvuk'}>
            {isMuted ? (
              <VolumeX className="w-5 h-5 text-s2s-error" strokeWidth={3} />
            ) : (
              <Volume2 className="w-5 h-5 text-s2s-blue" strokeWidth={3} />
            )}
          </button>

          {!isDesktop && (
            <button
              onClick={toggleTilt}
              className={`${iconBtn} ${tiltEnabled ? '!bg-s2s-yellow' : ''}`}
              title={tiltEnabled ? 'Isključi tilt' : 'Uključi tilt'}
            >
              <Compass className="w-5 h-5" strokeWidth={3} />
            </button>
          )}

          {isPlaying && (
            <button
              onClick={() => {
                setIsPaused((prev) => !prev);
                gameStateRef.current.isPaused = !gameStateRef.current.isPaused;
              }}
              className={iconBtn}
              title={isPaused ? 'Nastavi igru' : 'Pauziraj igru'}
            >
              {isPaused ? (
                <Play className="w-5 h-5 text-s2s-blue" strokeWidth={3} />
              ) : (
                <Pause className="w-5 h-5" strokeWidth={3} />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Main Canvas Container */}
      <div
        ref={stageRef}
        className="relative flex-1 min-h-0 w-full bg-s2s-blue-dark overflow-hidden flex items-center justify-center"
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          className={
            isDesktop
              ? 'h-full w-auto max-w-full object-contain block'
              : 'w-full h-full object-fill block'
          }
        />

        {/* Overlay when the game has not started */}
        {!isPlaying && (
          <div className="absolute inset-0 bg-s2s-ink/75 flex flex-col items-center justify-center p-6 text-center z-10 text-white overflow-y-auto">
            <div className="mb-4">
              <SkinAvatar avatarId={user?.avatar || 'default'} size={96} showGlow />
            </div>

            <h2 className="font-display font-black uppercase text-3xl sm:text-4xl text-white mb-6 tracking-tight text-center s2s-tilt-a [-webkit-text-stroke:2px_#000] [paint-order:stroke_fill]">
              <Brand>S2S</Brand> <span className="text-white">Climb</span>
            </h2>

            {user && (
              <div className="s2s-plate s2s-plate--y w-full max-w-xs mb-7 s2s-tilt-b">
                <div className="s2s-plate-in p-3 flex items-center justify-between text-left">
                  <div>
                    <span className="text-[10px] text-s2s-blue-dark font-display font-black uppercase block">REKORD</span>
                    <span className="text-lg font-display font-black">{user.highScore.toLocaleString()}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-s2s-blue-dark font-display font-black uppercase block">SPRAT</span>
                    <span className="text-lg font-display font-black">{user.maxFloor}</span>
                  </div>
                </div>
              </div>
            )}

            <button
              onClick={startGame}
              aria-label="Započni igru"
              className="w-full max-w-xs s2s-focus transition-transform duration-200 hover:-translate-y-0.5 hover:rotate-[-2deg] hover:[filter:drop-shadow(4px_4px_0_#FFD720)] active:translate-y-0.5"
            >
              <img src={`${import.meta.env.BASE_URL}ui/start-button.svg`} alt="Započni igru" className="w-full h-auto block" draggable={false} />
            </button>
          </div>
        )}

        {!isDesktop && isPlaying && (
          <div className="absolute inset-x-0 bottom-0 z-20 pointer-events-none flex items-end justify-between px-3 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              aria-label="Levo"
              className={dpadBtn}
              style={dpadPress(heldDir === 'left')}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                holdDir('left', true);
              }}
              onPointerUp={() => holdDir('left', false)}
              onPointerCancel={() => holdDir('left', false)}
              onLostPointerCapture={() => holdDir('left', false)}
            >
              <span className="s2s-plate-in h-full w-full flex items-center justify-center">
                <ChevronLeft className="h-10 w-10" strokeWidth={4} />
              </span>
            </button>
            <button
              type="button"
              aria-label="Desno"
              className={dpadBtn}
              style={dpadPress(heldDir === 'right')}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                holdDir('right', true);
              }}
              onPointerUp={() => holdDir('right', false)}
              onPointerCancel={() => holdDir('right', false)}
              onLostPointerCapture={() => holdDir('right', false)}
            >
              <span className="s2s-plate-in h-full w-full flex items-center justify-center">
                <ChevronRight className="h-10 w-10" strokeWidth={4} />
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Control hint bar below canvas */}
      <div className="w-full bg-s2s-blue-dark border-t-[3px] border-s2s-ink px-3 py-2 sm:p-3 flex items-center justify-center gap-2 text-xs text-white shrink-0 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {isDesktop ? (
          <>
            <button
              type="button"
              onClick={toggleAutoJump}
              aria-pressed={autoJump}
              title={autoJump ? 'Isključi auto jump (J)' : 'Uključi auto jump (J)'}
              className={`flex items-center space-x-1.5 px-3 py-1 font-display font-black text-[10px] uppercase rotate-[2.2deg] [clip-path:polygon(4%_0,100%_0,96%_100%,0_100%)] s2s-focus s2s-press ${
                autoJump ? 'bg-s2s-yellow text-s2s-ink' : 'bg-white text-s2s-ink'
              }`}
            >
              <Zap className={`w-3 h-3 ${autoJump ? 'fill-s2s-ink' : ''}`} />
              <span>{autoJump ? 'AUTO JUMP' : 'AUTO JUMP: OFF'}</span>
            </button>
            {!autoJump && (
              <span className="font-display font-black text-[10px] uppercase text-white">SPACE = SKOK</span>
            )}
          </>
        ) : (
          <div className="flex items-center space-x-1.5 bg-s2s-yellow text-s2s-ink px-3 py-1 font-display font-black text-[10px] uppercase rotate-[2.2deg] [clip-path:polygon(4%_0,100%_0,96%_100%,0_100%)]">
            <Zap className="w-3 h-3 fill-s2s-ink" />
            <span>AUTO JUMP</span>
          </div>
        )}
      </div>
    </div>
  );
};
