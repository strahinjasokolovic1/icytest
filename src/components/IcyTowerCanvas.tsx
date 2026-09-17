import React, { useEffect, useRef, useState } from 'react';
import { sound } from '../lib/audio';
import { User } from '../types';
import { GuaranaAvatar } from './GuaranaAvatar';
import { getAvatarImage } from '../lib/avatarImages';
import { Volume2, VolumeX, Pause, Play, Smartphone, Keyboard, Zap, Home, ChevronLeft, ChevronRight, Compass } from 'lucide-react';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  FIXED_DT,
  GAME,
  LIQUID_HEIGHT,
  MAX_PHYSICS_STEPS,
  TILE_CORNER_RADIUS,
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

export function getIsDesktopPlayfield() {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  return !coarse && window.innerWidth >= 1024;
}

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

const TILE_SRC: Record<PlatformType, string> = {
  normal: `${import.meta.env.BASE_URL}tiles/normal.png`,
  vanishing: `${import.meta.env.BASE_URL}tiles/vanishing.png`,
  spring: `${import.meta.env.BASE_URL}tiles/spring.png`,
  rocket: `${import.meta.env.BASE_URL}tiles/rocket.png`,
};

function createTileImages() {
  const images = {} as Record<PlatformType, HTMLImageElement>;
  (Object.keys(TILE_SRC) as PlatformType[]).forEach((type) => {
    const img = new Image();
    img.src = TILE_SRC[type];
    images[type] = img;
  });
  return images;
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

  // Refs for game loop state
  const gameStateRef = useRef({
    isPlaying: false,
    isPaused: false,
  });
  const worldRef = useRef(new GameWorld(user?.avatar || 'guarana-original'));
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
  const tileImagesRef = useRef<Record<PlatformType, HTMLImageElement> | null>(null);
  if (!tileImagesRef.current && typeof Image !== 'undefined') {
    tileImagesRef.current = createTileImages();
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
      avatar: user?.avatar || 'guarana-original',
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
              addParticles(player.x + player.width / 2, player.y + player.height, '#facc15', 14);
            }
          } else {
            sound.playJump(Math.min(1, event.speedAbs / GAME.PLAYER.maxSpeed));
            if (event.withParticles) {
              addParticles(player.x + player.width / 2, player.y + player.height, '#84cc16', 7);
            }
          }
          break;
        }
        case 'wallHit': {
          sound.playWallBounce();
          addParticles(event.x, event.y, '#facc15', 8);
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
          addParticles(event.x, event.y, '#06b6d4', 8, true);
          addParticles(event.x, event.y, '#ec4899', 6, true);
          addParticles(event.x, event.y, '#fbbf24', 6, true);
          triggerComboPopup('NITRO! +2000', 2000, player.x, player.y - world.cameraY, '#06b6d4');
          break;
        }
        case 'spring': {
          sound.playSuperJump(3);
          addParticles(event.x, event.y, '#f59e0b', 16);
          triggerComboPopup('SUPER JUMP!', 300, player.x, player.y - world.cameraY, '#eab308');
          break;
        }
        case 'vanish': {
          sound.playPlatformBreak();
          addParticles(event.x, event.y, '#ef4444', 12, false, true);
          addParticles(event.x - event.width * 0.25, event.y, '#f97316', 8, false, true);
          addParticles(event.x + event.width * 0.25, event.y, '#7f1d1d', 8, false, true);
          break;
        }
        case 'crumble':
          addParticles(event.x, event.y, '#ef4444', 10, false, true);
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
          },
          FIXED_DT,
          { width: canvasWidth, height: canvasHeight }
        );

        for (const event of events) {
          handleGameEvent(event, world);
        }

        if (world.player.isRocketFlying) {
          const p = world.player;
          addParticles(p.x + 8, p.y + p.height, '#06b6d4', 2, true);
          addParticles(p.x + p.width - 8, p.y + p.height, '#f43f5e', 2, true);
          addParticles(p.x + p.width / 2, p.y + p.height + 4, '#fbbf24', 2, true);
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

      // Background Tower Gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 0, canvasHeight);
      bgGrad.addColorStop(0, '#040406');
      bgGrad.addColorStop(0.5, '#0c0c10');
      bgGrad.addColorStop(1, '#040406');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);

      // Background Grid lines
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.04)';
      ctx.lineWidth = 1;
      for (let gy = 0; gy < canvasHeight; gy += 30) {
        ctx.beginPath();
        ctx.moveTo(WALL_THICKNESS, gy);
        ctx.lineTo(canvasWidth - WALL_THICKNESS, gy);
        ctx.stroke();
      }

      // Tower Side Walls
      const wallGrad = ctx.createLinearGradient(0, 0, 18, 0);
      wallGrad.addColorStop(0, '#22c55e');
      wallGrad.addColorStop(0.3, '#15803d');
      wallGrad.addColorStop(1, '#09090b');
      ctx.fillStyle = wallGrad;
      ctx.fillRect(0, 0, 18, canvasHeight);

      const rightWallGrad = ctx.createLinearGradient(canvasWidth - 18, 0, canvasWidth, 0);
      rightWallGrad.addColorStop(0, '#09090b');
      rightWallGrad.addColorStop(0.7, '#15803d');
      rightWallGrad.addColorStop(1, '#22c55e');
      ctx.fillStyle = rightWallGrad;
      ctx.fillRect(canvasWidth - 18, 0, 18, canvasHeight);

      // Save context for camera transformation
      ctx.save();
      ctx.translate(0, -state.cameraY);

      // TARGET RECORD MARKERS (Clean typography, no emojis)
      if (user && user.maxFloor > 0) {
        const pbY = estimateFloorY(user.maxFloor);
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([8, 4]);
        ctx.beginPath();
        ctx.moveTo(18, pbY);
        ctx.lineTo(canvasWidth - 18, pbY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#4ade80';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(`Lični Rekord: L${user.maxFloor}`, 24, pbY - 6);
      }

      if (globalTopScore > 0) {
        const topFloorApprox = Math.round(globalTopScore / 170);
        const topY = estimateFloorY(topFloorApprox);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(18, topY);
        ctx.lineTo(canvasWidth - 18, topY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(`Top #1 (${globalTopUser}): L${topFloorApprox}`, canvasWidth - 210, topY - 6);
      }

      // DRAW PLATFORMS as whole tile sprites
      const tileImages = tileImagesRef.current;
      for (const plat of world.platforms) {
        if (plat.isCracked) continue;
        if (plat.y < state.cameraY - TILE_SIZE || plat.y > state.cameraY + canvasHeight + TILE_SIZE) continue;

        const img = tileImages?.[plat.type];
        const pulse = Math.sin(time * 0.008 + (plat.pulsePhase || 0)) * 0.25 + 0.75;
        const crumblingBlink = plat.isCrumbling && Math.floor(plat.crumbleTimer / 4) % 2 === 0;

        ctx.save();
        if (plat.isCrumbling) {
          ctx.globalAlpha = crumblingBlink ? 0.35 : 0.9;
        }
        if (plat.type === 'rocket') {
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 10 * pulse;
        } else if (plat.type === 'spring') {
          ctx.shadowColor = '#eab308';
          ctx.shadowBlur = 8 * pulse;
        }

        const count = plat.tiles || Math.round(plat.width / TILE_SIZE);
        if (img && img.complete && img.naturalWidth > 0) {
          for (let i = 0; i < count; i++) {
            const tx = plat.x + i * TILE_SIZE;
            ctx.save();
            ctx.beginPath();
            ctx.roundRect(tx, plat.y, TILE_SIZE, TILE_SIZE, TILE_CORNER_RADIUS);
            ctx.clip();
            ctx.drawImage(img, tx, plat.y, TILE_SIZE, TILE_SIZE);
            ctx.restore();
          }
        } else {
          ctx.beginPath();
          ctx.roundRect(plat.x, plat.y, plat.width, plat.height, TILE_CORNER_RADIUS);
          ctx.fillStyle =
            plat.type === 'rocket'
              ? '#2563eb'
              : plat.type === 'spring'
                ? '#eab308'
                : plat.type === 'vanishing'
                  ? '#dc2626'
                  : '#16a34a';
          ctx.fill();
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

      // DRAW GUARANA OWL AVATAR HEAD ONLY
      const p = player;
      const charAvatar = p.avatar || 'guarana-original';
      const avatarImg = getAvatarImage(charAvatar);

      ctx.save();
      ctx.translate(p.x + p.width / 2, p.y + p.height / 2);
      if (p.rotation) {
        ctx.rotate((p.rotation * Math.PI) / 180);
      }

      if (p.isRocketFlying) {
        ctx.shadowColor = '#06b6d4';
        ctx.shadowBlur = 18;
      } else if (p.glowTier >= 2) {
        ctx.shadowColor = '#f43f5e';
        ctx.shadowBlur = 20;
      } else if (p.glowTier >= 1 || Math.abs(p.vx) > GAME.PLAYER.maxSpeed) {
        ctx.shadowColor = '#facc15';
        ctx.shadowBlur = 16;
      } else if (p.isFlipping) {
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = 12;
      }

      if (!p.facingRight) {
        ctx.scale(-1, 1);
      }

      if (avatarImg.complete && avatarImg.naturalWidth > 0) {
        ctx.drawImage(avatarImg, -p.width / 2, -p.height / 2, p.width, p.height);
      } else {
        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(0, 0, p.width / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      ctx.restore(); // player sprite

      ctx.restore(); // camera

      const liquidTopY = canvasHeight - LIQUID_HEIGHT;
      const liquidGrad = ctx.createLinearGradient(0, liquidTopY, 0, canvasHeight);
      liquidGrad.addColorStop(0, 'rgba(16, 185, 129, 0.94)');
      liquidGrad.addColorStop(0.25, 'rgba(5, 150, 105, 0.96)');
      liquidGrad.addColorStop(0.65, 'rgba(6, 78, 59, 0.98)');
      liquidGrad.addColorStop(1, '#022c22');
      ctx.fillStyle = liquidGrad;

      ctx.beginPath();
      ctx.moveTo(18, canvasHeight);
      ctx.lineTo(18, liquidTopY);
      for (let x = 18; x <= canvasWidth - 18; x += 6) {
        const wave =
          Math.sin(time * 0.005 + x * 0.035) * 5 +
          Math.sin(time * 0.009 + x * 0.06) * 2.5;
        ctx.lineTo(x, liquidTopY + wave);
      }
      ctx.lineTo(canvasWidth - 18, canvasHeight);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#a3e635';
      ctx.lineWidth = 4;
      ctx.shadowColor = '#84cc16';
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      for (const b of toxicBubblesRef.current) {
        const bY = liquidTopY + b.relY;
        const bX = b.x + Math.sin(b.phase) * 4;
        if (bY < liquidTopY || bY > canvasHeight) continue;
        ctx.save();
        ctx.fillStyle = `rgba(163, 230, 53, ${b.alpha * 0.65})`;
        ctx.beginPath();
        ctx.arc(bX, bY, b.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.beginPath();
        ctx.arc(bX - b.size * 0.3, bY - b.size * 0.3, b.size * 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const overlayGauge = state.comboGauge;
      const barWidth = 12;
      const barHeight = 140;
      const barX = canvasWidth - 22;
      const barY = 48;
      ctx.fillStyle = 'rgba(24, 24, 27, 0.85)';
      ctx.fillRect(barX - 3, barY - 3, barWidth + 6, barHeight + 6);
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(barX, barY, barWidth, barHeight);
      const fillHeight = (overlayGauge.value / overlayGauge.max) * barHeight;
      ctx.fillStyle = overlayGauge.value > 70 ? '#ef4444' : overlayGauge.value > 50 ? '#f97316' : '#eab308';
      ctx.fillRect(barX, barY + barHeight - fillHeight, barWidth, fillHeight);
      ctx.strokeStyle = '#facc15';
      ctx.strokeRect(barX, barY, barWidth, barHeight);
      ctx.fillStyle = '#facc15';
      ctx.font = '900 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('COMBO', barX + barWidth / 2, barY - 8);

      if (overlayGauge.displayTimer > 0 && overlayGauge.labelText) {
        ctx.fillStyle = '#f97316';
        ctx.font = 'italic 900 26px sans-serif';
        ctx.textAlign = 'center';
        ctx.shadowColor = '#000';
        ctx.shadowBlur = 10;
        ctx.fillText(`${overlayGauge.labelText} +${overlayGauge.comboCount}`, canvasWidth / 2, 86);
        ctx.shadowBlur = 0;
      }

      // COMBO POPUPS (Clean typography, no emojis)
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
        ctx.scale(popup.scale, popup.scale);

        ctx.fillStyle = popup.color || '#facc15';
        ctx.font = '900 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.shadowColor = '#000000';
        ctx.shadowBlur = 8;
        ctx.fillText(popup.text, 0, 0);

        ctx.restore();
      }

      // PAUSE OVERLAY
      if (flow.isPaused) {
        ctx.fillStyle = 'rgba(5, 5, 5, 0.85)';
        ctx.fillRect(0, 0, canvasWidth, canvasHeight);

        ctx.fillStyle = '#22c55e';
        ctx.font = '900 28px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('PAUZIRANO', canvasWidth / 2, canvasHeight / 2 - 15);
        ctx.font = 'bold 13px sans-serif';
        ctx.fillStyle = '#a1a1aa';
        ctx.fillText('[P] NASTAVI', canvasWidth / 2, canvasHeight / 2 + 15);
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
        ctx.fillStyle = '#a3e635';
        ctx.font = '11px monospace';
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

  return (
    <div className="flex flex-col w-full h-full min-h-0 min-w-0 overflow-hidden bg-[#070709]">
      {/* Game Header Stats Bar */}
      <div className="w-full bg-zinc-950 border-b-2 border-lime-500/40 px-2 py-1.5 sm:px-4 sm:py-2 flex items-center justify-between gap-2 min-w-0 shadow-2xl text-white shrink-0 pt-[max(0.375rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <div className="bg-black/90 border border-lime-500/40 px-2 py-1 sm:px-3 sm:py-1.5 rounded-2xl shadow-inner">
            <span className="text-[9px] sm:text-[10px] text-lime-400 block font-black uppercase tracking-wider">REZULTAT</span>
            <span className="text-base sm:text-xl font-black text-lime-400 font-mono tracking-tight tabular-nums">{currentScore}</span>
          </div>

          <div className="bg-black/90 border border-yellow-500/40 px-2 py-1 sm:px-3 sm:py-1.5 rounded-2xl shadow-inner">
            <span className="text-[9px] sm:text-[10px] text-yellow-400 block font-black uppercase tracking-wider">SPRAT</span>
            <span className="text-base sm:text-xl font-black text-yellow-400 font-mono tracking-tight">L{currentFloor}</span>
          </div>
        </div>

        {/* Game Controls */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {onExitToMenu && (
            <button
              onClick={onExitToMenu}
              className="p-2 sm:p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors border border-zinc-700 active:scale-95 flex items-center space-x-1"
              title="Povratak u glavni meni"
            >
              <Home className="w-4 h-4" />
              <span className="text-xs font-bold hidden sm:inline">Meni</span>
            </button>
          )}

          <button
            onClick={toggleMute}
            className="p-2 sm:p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 transition-colors border border-zinc-700 active:scale-95"
            title={isMuted ? 'Uključi Zvuk' : 'Isključi Zvuk'}
          >
            {isMuted ? <VolumeX className="w-5 h-5 text-red-400" /> : <Volume2 className="w-5 h-5 text-lime-400" />}
          </button>

          {!isDesktop && (
            <button
              onClick={toggleTilt}
              className={`p-2 sm:p-2.5 rounded-xl transition-colors border active:scale-95 ${
                tiltEnabled
                  ? 'bg-lime-500/20 border-lime-400 text-lime-300'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
              }`}
              title={tiltEnabled ? 'Isključi tilt' : 'Uključi tilt'}
            >
              <Compass className="w-5 h-5" />
            </button>
          )}

          {isPlaying && (
            <button
              onClick={() => {
                setIsPaused((prev) => !prev);
                gameStateRef.current.isPaused = !gameStateRef.current.isPaused;
              }}
              className="p-2 sm:p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 transition-colors border border-zinc-700 active:scale-95"
              title={isPaused ? 'Nastavi igru' : 'Pauziraj igru'}
            >
              {isPaused ? <Play className="w-5 h-5 text-lime-400" /> : <Pause className="w-5 h-5 text-yellow-400" />}
            </button>
          )}
        </div>
      </div>

      {/* Main Canvas Container */}
      <div
        ref={stageRef}
        className="relative flex-1 min-h-0 w-full bg-[#050506] overflow-hidden flex items-center justify-center"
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

        {/* Minimalist Overlay when game has not started (Clean, zero text clutter) */}
        {!isPlaying && (
          <div className="absolute inset-0 bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center z-10 text-white">
            <div className="mb-4">
              <GuaranaAvatar avatarId={user?.avatar || 'guarana-original'} size={88} showGlow />
            </div>

            <h2 className="text-2xl sm:text-3xl font-black italic text-white mb-6 tracking-tight text-center">
              GUARANA <span className="text-lime-400">NO SLEEP</span> CLIMB
            </h2>

            {user && (
              <div className="bg-zinc-950/90 border border-zinc-800 rounded-2xl p-3 w-full max-w-xs mb-6 flex items-center justify-between text-left shadow-inner">
                <div>
                  <span className="text-[9px] text-zinc-500 font-black uppercase block">REKORD</span>
                  <span className="text-base font-black text-lime-400 font-mono">{user.highScore.toLocaleString()}</span>
                </div>
                <div className="text-right">
                  <span className="text-[9px] text-zinc-500 font-black uppercase block">SPRAT</span>
                  <span className="text-base font-black text-yellow-400 font-mono">L{user.maxFloor}</span>
                </div>
              </div>
            )}

            <button
              onClick={startGame}
              className="w-full max-w-xs bg-gradient-to-r from-lime-500 via-emerald-400 to-lime-400 hover:from-lime-400 hover:to-emerald-300 text-black font-black py-4 px-8 rounded-2xl shadow-[0_0_35px_rgba(34,197,94,0.45)] transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center space-x-2.5 text-lg uppercase tracking-wider"
            >
              <Play className="w-6 h-6 fill-current" />
              <span>ZAPOČNI IGRU</span>
            </button>
          </div>
        )}

        {!isDesktop && isPlaying && (
          <div className="absolute inset-x-0 bottom-0 z-20 pointer-events-none flex items-end justify-between px-3 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              aria-label="Levo"
              className={`pointer-events-auto flex h-[4.75rem] w-[4.75rem] items-center justify-center rounded-full border-2 select-none touch-none ${
                heldDir === 'left'
                  ? 'bg-lime-400 text-black border-lime-200 scale-95'
                  : 'bg-black/55 text-lime-300 border-lime-400/50'
              }`}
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
              <ChevronLeft className="h-10 w-10" strokeWidth={3} />
            </button>
            <button
              type="button"
              aria-label="Desno"
              className={`pointer-events-auto flex h-[4.75rem] w-[4.75rem] items-center justify-center rounded-full border-2 select-none touch-none ${
                heldDir === 'right'
                  ? 'bg-lime-400 text-black border-lime-200 scale-95'
                  : 'bg-black/55 text-lime-300 border-lime-400/50'
              }`}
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
              <ChevronRight className="h-10 w-10" strokeWidth={3} />
            </button>
          </div>
        )}
      </div>

      {/* Sleek Control Bar below canvas */}
      <div className="w-full bg-zinc-950 border-t-2 border-lime-500/40 px-3 py-2 sm:p-3 flex items-center justify-between gap-2 text-xs text-zinc-400 shadow-2xl shrink-0 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center space-x-2">
          {isDesktop ? (
            <Keyboard className="w-4 h-4 text-lime-400 shrink-0" />
          ) : (
            <Smartphone className="w-4 h-4 text-lime-400 shrink-0" />
          )}
          <span className="font-mono text-zinc-300">
            {isDesktop ? '← → / A D' : tiltEnabled ? 'Strelice + Tilt' : 'Strelice levo / desno'}
          </span>
        </div>
        <div className="flex items-center space-x-1.5 bg-lime-500/15 text-lime-400 px-2.5 py-1 rounded-xl border border-lime-500/30 font-black text-[10px] uppercase">
          <Zap className="w-3 h-3 fill-lime-400" />
          <span>AUTO JUMP</span>
        </div>
      </div>
    </div>
  );
};
