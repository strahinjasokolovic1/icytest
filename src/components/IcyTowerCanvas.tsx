import React, { useEffect, useRef, useState, useCallback } from 'react';
import { sound } from '../lib/audio';
import { User } from '../types';
import { GuaranaAvatar } from './GuaranaAvatar';
import { getAvatarImage } from '../lib/avatarImages';
import { Volume2, VolumeX, Pause, Play, Smartphone, Keyboard, Zap, Home } from 'lucide-react';

const CANVAS_WIDTH = 480;
const CANVAS_HEIGHT = 640;
const GROUND_Y = 585;
const FLOOR_GAP = 144; // ~90% of a normal jump apex (~160px)
const INITIAL_LIQUID_FILL = 80;
const MIN_LIQUID_FILL = 48;
const LIQUID_RISE_PER_SEC = 18;
const PLAYER_SIZE = 48; // ~15% larger than 42
const COMBO_TIMEOUT_SEC = 3;
const WALL_BOUNCE_BOOST = 1.18;
const WALL_BOUNCE_REVERSE_BOOST = 1.28;
const WALL_BOUNCE_MIN_SPEED = 6.4;
const WALL_BOUNCE_MAX_SPEED = 14.8;
const RUN_MAX_SPEED = 7.2;
const RUN_MOMENTUM_PER_SEC = 2.5;
const ROCKET_MAX_SPEED = 11.5;
const GRAVITY = 0.48;
const NORMAL_JUMP_VY = -12.4;
const SUPER_JUMP_SPEED_THRESHOLD = 5.2;
const TILT_DEADZONE = 0.09;
const TILT_FULL_GAMMA = 22;

export function getIsDesktopPlayfield() {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  return !coarse && window.innerWidth >= 1024;
}

function floorWorldY(floor: number) {
  return GROUND_Y - floor * FLOOR_GAP;
}

function clampLiquidFill(fill: number, canvasHeight: number) {
  return Math.max(MIN_LIQUID_FILL, Math.min(canvasHeight * 0.9, fill));
}

function drawToxicSoda(
  ctx: CanvasRenderingContext2D,
  fill: number,
  canvasWidth: number,
  canvasHeight: number,
  time: number,
  bubbles: ToxicBubble[]
) {
  const top = canvasHeight - fill;
  const bottom = canvasHeight + 2;

  const liquidGrad = ctx.createLinearGradient(0, top, 0, bottom);
  liquidGrad.addColorStop(0, 'rgba(16, 185, 129, 0.94)');
  liquidGrad.addColorStop(0.25, 'rgba(5, 150, 105, 0.96)');
  liquidGrad.addColorStop(0.65, 'rgba(6, 78, 59, 0.98)');
  liquidGrad.addColorStop(1, '#022c22');
  ctx.fillStyle = liquidGrad;

  ctx.beginPath();
  ctx.moveTo(18, bottom);
  ctx.lineTo(18, top);
  for (let x = 18; x <= canvasWidth - 18; x += 6) {
    const wave =
      Math.sin(time * 0.005 + x * 0.035) * 6 +
      Math.sin(time * 0.009 + x * 0.06) * 3;
    ctx.lineTo(x, top + wave);
  }
  ctx.lineTo(canvasWidth - 18, bottom);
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

  for (const b of bubbles) {
    const bY = top + b.relY;
    const bX = b.x + Math.sin(time * 0.004 + b.phase) * 6;
    if (bX < 18 || bX > canvasWidth - 18 || bY < top || bY > bottom) continue;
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
  speed: number;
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

export type PlatformType = 'normal' | 'vanishing' | 'spring' | 'rocket';

interface Platform {
  floor: number;
  x: number;
  y: number;
  width: number;
  height: number;
  type: PlatformType;
  isCracked?: boolean;
  pulsePhase?: number;
  cracks?: Array<{ x1: number; y1: number; x2: number; y2: number }>;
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
  const [tiltEnabled] = useState(true);
  const [isDesktop, setIsDesktop] = useState(() => getIsDesktopPlayfield());
  const isDesktopRef = useRef(getIsDesktopPlayfield());

  // Refs for game loop state
  const gameStateRef = useRef({
    isPlaying: false,
    isPaused: false,
    score: 0,
    currentFloor: 0,
    maxFloorReached: 0,
    combo: 0,
    maxCombo: 0,
    lastLandedFloor: 0,
    lastLandTime: 0,
    cameraY: 0,
    targetCameraY: 0,
    liquidFill: INITIAL_LIQUID_FILL,
    liquidDrainTo: null as number | null,
    timeElapsed: 0,
    rocketFlightTimer: 0,
  });
  const canvasSizeRef = useRef({ width: CANVAS_WIDTH, height: CANVAS_HEIGHT });
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Player physics ref (avatar head)
  const playerRef = useRef({
    x: 220,
    y: GROUND_Y - PLAYER_SIZE,
    width: PLAYER_SIZE,
    height: PLAYER_SIZE,
    vx: 0,
    vy: NORMAL_JUMP_VY,
    isGrounded: false,
    facingRight: true,
    runTime: 0,
    isRocketFlying: false,
    avatar: user?.avatar || 'guarana-original',
  });

  // Update avatar ref if user profile updates
  useEffect(() => {
    if (user?.avatar) {
      playerRef.current.avatar = user.avatar;
    }
  }, [user]);

  const platformsRef = useRef<Platform[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const toxicBubblesRef = useRef<ToxicBubble[]>([]);
  const comboPopupsRef = useRef<ComboPopup[]>([]);
  const keysRef = useRef<Record<string, boolean>>({});

  // Initialize toxic bubbles
  const initToxicBubbles = () => {
    const bubbles: ToxicBubble[] = [];
    for (let i = 0; i < 16; i++) {
      bubbles.push({
        x: Math.random() * 480,
        relY: Math.random() * 50 + 8,
        size: Math.random() * 6 + 2.5,
        speed: Math.random() * 35 + 20,
        phase: Math.random() * Math.PI * 2,
        alpha: Math.random() * 0.7 + 0.3,
      });
    }
    toxicBubblesRef.current = bubbles;
  };

  // Generate platforms with 28px height for clear icons
  const initPlatforms = useCallback(() => {
    const plats: Platform[] = [];
    const canvasWidth = CANVAS_WIDTH;
    const tileHeight = 28; // Thicker platform for beautiful icon visibility

    // Floor 0 (Ground platform)
    plats.push({
      floor: 0,
      x: 20,
      y: GROUND_Y,
      width: canvasWidth - 40,
      height: tileHeight,
      type: 'normal',
      pulsePhase: 0,
    });

    // Generate floors 1 to 600
    for (let f = 1; f <= 600; f++) {
      const y = floorWorldY(f);
      const playLeft = 28;
      const playRight = canvasWidth - 28;

      let width: number;
      let x: number;

      // Early floors are narrow and alternate sides so standing still cannot clear them.
      if (f <= 14) {
        width = 86 + Math.floor(Math.random() * 28);
        const maxX = playRight - width;
        const band = Math.max(8, Math.floor((maxX - playLeft) * 0.38));
        if (f % 2 === 1) {
          x = playLeft + Math.floor(Math.random() * band);
        } else {
          x = maxX - Math.floor(Math.random() * band);
        }
      } else {
        const baseNarrow = 150 * Math.pow(0.993, f - 14);
        width = Math.max(68, Math.round(baseNarrow + (Math.random() * 16 - 8)));
        x = Math.floor(playLeft + Math.random() * Math.max(8, playRight - playLeft - width));
      }

      let type: PlatformType = 'normal';
      const rand = Math.random();

      if (f > 4 && rand < 0.038) {
        type = 'rocket'; // Nitro Lightning (+2000)
      } else if (f > 3 && rand >= 0.038 && rand < 0.18) {
        type = 'spring'; // Super Jump Up-Arrow
      } else if (f > 5 && rand >= 0.18 && rand < 0.36) {
        type = 'vanishing'; // Cracked Fracture Tile
      } else {
        type = 'normal';
      }

      // Generate fracture crack lines
      const cracks: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
      if (type === 'vanishing') {
        const numCracks = Math.floor(width / 16) + 3;
        for (let c = 0; c < numCracks; c++) {
          const startRelX = Math.random() * width;
          const endRelX = startRelX + (Math.random() * 20 - 10);
          cracks.push({
            x1: startRelX,
            y1: Math.random() * 7,
            x2: endRelX,
            y2: tileHeight - Math.random() * 7,
          });
        }
      }

      plats.push({
        floor: f,
        x,
        y,
        width,
        height: tileHeight,
        type,
        pulsePhase: Math.random() * Math.PI * 2,
        cracks,
      });
    }

    platformsRef.current = plats;
    initToxicBubbles();
  }, []);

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
    initPlatforms();
    particlesRef.current = [];
    comboPopupsRef.current = [];

    gameStateRef.current = {
      isPlaying: true,
      isPaused: false,
      score: 0,
      currentFloor: 0,
      maxFloorReached: 0,
      combo: 0,
      maxCombo: 0,
      lastLandedFloor: 0,
      lastLandTime: 0,
      cameraY: 0,
      targetCameraY: 0,
      liquidFill: INITIAL_LIQUID_FILL,
      liquidDrainTo: null as number | null,
      timeElapsed: 0,
      rocketFlightTimer: 0,
    };

    const desktopStart = isDesktopRef.current;
    playerRef.current = {
      x: 220,
      y: GROUND_Y - PLAYER_SIZE,
      width: PLAYER_SIZE,
      height: PLAYER_SIZE,
      vx: 0,
      vy: desktopStart ? 0 : NORMAL_JUMP_VY,
      isGrounded: desktopStart,
      facingRight: true,
      runTime: 0,
      isRocketFlying: false,
      avatar: user?.avatar || 'guarana-original',
    };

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
    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.gamma !== null && e.gamma !== undefined) {
        const normalized = Math.max(-1, Math.min(1, e.gamma / TILT_FULL_GAMMA));
        tiltAngleRef.current = normalized;
      }
    };

    if (window.DeviceOrientationEvent) {
      window.addEventListener('deviceorientation', handleOrientation);
    }

    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, []);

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
    // Match the published arcade: physics is authored per 60 FPS frame.
    const FIXED_DT = 1 / 60;
    const MAX_PHYSICS_STEPS = 5;

    const loop = (time: number) => {
      const frameDt = Math.min((time - lastTime) / 1000, 0.1);
      lastTime = time;

      const state = gameStateRef.current;
      const player = playerRef.current;
      const canvasWidth = canvasSizeRef.current.width;
      const canvasHeight = canvasSizeRef.current.height;
      const useAutoJump = !isDesktopRef.current;

      if (state.isPlaying && !state.isPaused) {
        physicsAccumulator += frameDt;
      } else {
        physicsAccumulator = 0;
      }

      // 1. UPDATE PHYSICS at a locked 60 Hz so high-refresh screens stay arcade-speed
      let physicsSteps = 0;
      while (
        state.isPlaying &&
        !state.isPaused &&
        physicsAccumulator >= FIXED_DT &&
        physicsSteps < MAX_PHYSICS_STEPS
      ) {
        const dt = FIXED_DT;
        physicsAccumulator -= FIXED_DT;
        physicsSteps += 1;

        state.timeElapsed += dt;

        // Gather Inputs
        const left = keysRef.current['ArrowLeft'] || keysRef.current['KeyA'] || touchLeftRef.current;
        const right = keysRef.current['ArrowRight'] || keysRef.current['KeyD'] || touchRightRef.current;
        const jumpHeld =
          keysRef.current['Space'] || keysRef.current['ArrowUp'] || keysRef.current['KeyW'];
        const tiltVal = tiltEnabled ? tiltAngleRef.current : 0;
        const pushingLeft = left || tiltVal < -TILT_DEADZONE;
        const pushingRight = right || tiltVal > TILT_DEADZONE;

        // Horizontal movement: hold a direction to build speed; walls add more.
        const momentumMax = player.isRocketFlying ? ROCKET_MAX_SPEED : WALL_BOUNCE_MAX_SPEED;
        const runCap = player.isRocketFlying
          ? ROCKET_MAX_SPEED
          : Math.min(momentumMax, RUN_MAX_SPEED + player.runTime * RUN_MOMENTUM_PER_SEC);
        const accel = player.isGrounded ? 0.82 : 0.64;
        const tiltMag = Math.abs(tiltVal);

        if (tiltMag > TILT_DEADZONE) {
          const smoothTilt = Math.sign(tiltVal) * Math.pow(tiltMag, 1.12);
          player.vx += smoothTilt * accel * 1.0;
          player.facingRight = tiltVal > 0;
        } else if (left) {
          player.vx -= accel;
          player.facingRight = false;
        } else if (right) {
          player.vx += accel;
          player.facingRight = true;
        }

        const holdingDir = pushingLeft || pushingRight;
        const movingWithInput =
          (pushingRight && player.vx >= 0) || (pushingLeft && player.vx <= 0);
        if (holdingDir && movingWithInput) {
          player.runTime += dt;
        } else if (holdingDir) {
          player.runTime = Math.max(0, player.runTime - dt * 3);
        } else {
          player.runTime = Math.max(0, player.runTime - dt * 2);
        }

        const friction = player.isRocketFlying
          ? 0.965
          : movingWithInput
            ? 0.993
            : holdingDir
              ? 0.88
              : 0.955;
        player.vx *= friction;

        const absVx = Math.abs(player.vx);
        if (absVx > momentumMax) {
          player.vx = Math.sign(player.vx) * momentumMax;
        } else if (absVx > runCap) {
          // Keep wall-chain speed while holding the bounce direction.
          if (!movingWithInput) {
            const decayed = Math.sign(player.vx) * Math.max(runCap, absVx * 0.97);
            player.vx = decayed;
          }
        } else {
          player.vx = Math.max(-runCap, Math.min(runCap, player.vx));
        }

        const applySpeedJump = (speedAbs: number, withParticles: boolean) => {
          const isSuperJump = speedAbs > SUPER_JUMP_SPEED_THRESHOLD;
          if (isSuperJump) {
            const extra = (speedAbs - 3.4) * 0.82;
            player.vy = Math.max(-20.6, NORMAL_JUMP_VY - extra);
            sound.playSuperJump(state.combo);
            if (withParticles) {
              addParticles(player.x + player.width / 2, player.y + player.height, '#22c55e', 14);
            }
          } else {
            player.vy = NORMAL_JUMP_VY;
            sound.playJump(Math.min(1, speedAbs / Math.max(1, runCap)));
            if (withParticles) {
              addParticles(player.x + player.width / 2, player.y + player.height, '#84cc16', 7);
            }
          }
          player.isGrounded = false;
        };

        // ROCKET FLIGHT LOGIC
        if (state.rocketFlightTimer > 0) {
          state.rocketFlightTimer -= dt;
          player.isRocketFlying = true;
          player.vy = -20.5;
          player.isGrounded = false;

          addParticles(player.x + 8, player.y + player.height, '#06b6d4', 2, true);
          addParticles(player.x + player.width - 8, player.y + player.height, '#f43f5e', 2, true);
          addParticles(player.x + player.width / 2, player.y + player.height + 4, '#fbbf24', 2, true);
        } else {
          player.isRocketFlying = false;
          if (player.isGrounded) {
            player.vy = 0;
          } else {
            player.vy += GRAVITY;
          }
        }

        // Manual jump on desktop (Space / W / ArrowUp) after gravity so jump height stays full
        if (!useAutoJump && player.isGrounded && jumpHeld && !player.isRocketFlying) {
          applySpeedJump(Math.abs(player.vx), true);
        }

        // Update positions
        const prevFeet = player.y + player.height;
        player.x += player.vx;
        player.y += player.vy;
        const playerFeet = player.y + player.height;

        // WALL COLLISIONS & BOUNCES
        // Hitting a wall always keeps + boosts speed (Icy Tower). Reverse input adds extra.
        const leftWall = 18;
        const rightWall = canvasWidth - 18 - player.width;
        const hitLeftWall = player.x < leftWall && player.vx < 0;
        const hitRightWall = player.x > rightWall && player.vx > 0;

        if (hitLeftWall || hitRightWall) {
          const hitLeft = hitLeftWall;
          const incomingSpeed = Math.abs(player.vx);
          player.x = hitLeft ? leftWall : rightWall;

          if (incomingSpeed > 2) {
            sound.playWallBounce();
            addParticles(
              hitLeft ? leftWall : rightWall + player.width,
              player.y + player.height / 2,
              '#4ade80',
              8
            );
          }

          const reversedInput = hitLeft ? pushingRight : pushingLeft;
          const boost = reversedInput ? WALL_BOUNCE_REVERSE_BOOST : WALL_BOUNCE_BOOST;
          const newSpeed = Math.min(
            WALL_BOUNCE_MAX_SPEED,
            Math.max(incomingSpeed, WALL_BOUNCE_MIN_SPEED) * boost + 0.55
          );
          player.vx = (hitLeft ? 1 : -1) * newSpeed;
          player.facingRight = hitLeft;
          player.runTime = Math.min(4, player.runTime + 0.35);
        } else if (player.x < leftWall) {
          player.x = leftWall;
        } else if (player.x > rightWall) {
          player.x = rightWall;
        }

        // Combo timeout (~3s without reaching a new floor)
        if (state.combo > 0 && state.timeElapsed - state.lastLandTime > COMBO_TIMEOUT_SEC) {
          state.combo = 0;
        }

        // PLATFORM COLLISION & JUMP
        let groundedThisFrame = false;

        if (player.vy >= 0) {
          const approxFloor = Math.round((GROUND_Y - playerFeet) / FLOOR_GAP);
          const from = Math.max(0, approxFloor - 3);
          const to = Math.min(platformsRef.current.length - 1, approxFloor + 3);

          for (let i = from; i <= to; i++) {
            const plat = platformsRef.current[i];
            if (plat.isCracked) continue;

            if (
              playerFeet >= plat.y &&
              prevFeet <= plat.y + 16 &&
              player.x + player.width >= plat.x &&
              player.x <= plat.x + plat.width
            ) {
              player.y = plat.y - player.height;
              groundedThisFrame = true;

              // Stay on the same platform while waiting to jump (desktop)
              if (player.isGrounded && plat.type === 'normal') {
                break;
              }

              const speedAbs = Math.abs(player.vx);

              // 1. ROCKET NITRO PLATFORM
              if (plat.type === 'rocket') {
                sound.playRocketLaunch();
                state.score += 2000;
                state.rocketFlightTimer = 1.35;
                player.vy = -23.5;
                player.isGrounded = false;

                // Shrink the on-screen soda band to half. It stays in the frame.
                state.liquidDrainTo = Math.max(MIN_LIQUID_FILL, state.liquidFill * 0.5);

                addParticles(plat.x + plat.width / 2, plat.y, '#06b6d4', 8, true);
                addParticles(plat.x + plat.width / 2, plat.y, '#ec4899', 6, true);
                addParticles(plat.x + plat.width / 2, plat.y, '#fbbf24', 6, true);

                triggerComboPopup('NITRO DRAIN! +2000', 2000, player.x, player.y - state.cameraY, '#06b6d4');
              }
              // 2. SPRING PLATFORM
              else if (plat.type === 'spring') {
                player.vy = -17.8;
                player.isGrounded = false;
                sound.playSuperJump(3);
                addParticles(player.x + player.width / 2, plat.y, '#f59e0b', 16);
                triggerComboPopup('SUPER JUMP!', 300, player.x, player.y - state.cameraY, '#eab308');
              }
              // 3. VANISHING FRACTURED PLATFORM (always bounce — tile is gone)
              else if (plat.type === 'vanishing') {
                plat.isCracked = true;
                plat.y = 999999;
                sound.playPlatformBreak();

                addParticles(plat.x + plat.width / 2, playerFeet, '#ef4444', 12, false, true);
                addParticles(plat.x + plat.width * 0.25, playerFeet, '#f97316', 8, false, true);
                addParticles(plat.x + plat.width * 0.75, playerFeet, '#7f1d1d', 8, false, true);

                applySpeedJump(speedAbs, false);
              }
              // 4. NORMAL PLATFORM
              else if (useAutoJump) {
                applySpeedJump(speedAbs, true);
              } else {
                player.vy = 0;
                player.isGrounded = true;
              }

              // CALCULATE FLOORS AND COMBOS
              if (plat.floor < state.lastLandedFloor) {
                state.combo = 0;
                state.lastLandedFloor = plat.floor;
              } else if (plat.floor > state.lastLandedFloor) {
                const skipped = plat.floor - state.lastLandedFloor;
                state.lastLandTime = state.timeElapsed;

                if (skipped >= 2) {
                  state.combo += 1;
                  if (state.combo > state.maxCombo) {
                    state.maxCombo = state.combo;
                  }

                  const bonusPoints = skipped * 250 + state.combo * 150;
                  state.score += bonusPoints;

                  let comboText = 'SUPER JUMP!';
                  if (skipped === 2) comboText = 'SOVA SKOK!';
                  else if (skipped === 3) comboText = 'NO SLEEP!';
                  else if (skipped === 4) comboText = 'ASIANA HYPER!';
                  else if (skipped === 5) comboText = 'JOKER ENERGY!';
                  else if (skipped >= 6) comboText = 'ULTRA GUARANA!';

                  triggerComboPopup(`${comboText} +${bonusPoints}`, bonusPoints, player.x, player.y - state.cameraY);
                  sound.playCombo(skipped);
                } else {
                  state.combo = 0;
                  state.score += 10;
                }

                state.lastLandedFloor = plat.floor;

                if (plat.floor > state.maxFloorReached) {
                  state.maxFloorReached = plat.floor;
                  state.currentFloor = plat.floor;
                }
              }

              break;
            }
          }
        }

        if (!groundedThisFrame && player.isGrounded) {
          player.isGrounded = false;
        }

        // CAMERA TRACKING
        const targetCamY = Math.min(0, player.y - canvasHeight * 0.42);
        if (targetCamY < state.cameraY) {
          state.cameraY += (targetCamY - state.cameraY) * 0.16;
        }

        // Soda is a screen-space band. Camera/jumps never move it; only time and nitro do.
        if (state.liquidDrainTo !== null) {
          const drainPxPerSec = Math.max(140, (state.liquidFill - state.liquidDrainTo) * 2.2);
          state.liquidFill -= drainPxPerSec * dt;
          if (state.liquidFill <= state.liquidDrainTo) {
            state.liquidFill = state.liquidDrainTo;
            state.liquidDrainTo = null;
          }
        } else {
          state.liquidFill += LIQUID_RISE_PER_SEC * dt;
        }
        state.liquidFill = clampLiquidFill(state.liquidFill, canvasHeight);

        const liquidTopWorldY = state.cameraY + canvasHeight - state.liquidFill;

        for (const bubble of toxicBubblesRef.current) {
          bubble.relY -= bubble.speed * dt;
          if (bubble.relY < 0 || bubble.relY > state.liquidFill) {
            bubble.relY = state.liquidFill * (0.45 + Math.random() * 0.5);
            bubble.x = Math.random() * (canvasWidth - 36) + 18;
          }
        }

        if (player.y > liquidTopWorldY || player.y > state.cameraY + canvasHeight + 40) {
          state.isPlaying = false;
          setIsPlaying(false);
          sound.playGameOver();
          onGameOver(state.score, state.maxFloorReached, state.maxCombo);
        }
      }
      if (physicsSteps >= MAX_PHYSICS_STEPS) {
        physicsAccumulator = 0;
      }

      if (physicsSteps > 0 && time - lastHudMs > 80) {
        lastHudMs = time;
        setCurrentScore(Math.round(state.score));
        setCurrentFloor(state.maxFloorReached);
      }

      const visualScale = Math.min(frameDt * 60, 2.5);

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
        ctx.moveTo(18, gy);
        ctx.lineTo(canvasWidth - 18, gy);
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
        const pbY = floorWorldY(user.maxFloor);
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
        const topY = floorWorldY(topFloorApprox);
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

      // DRAW 4 PLATFORM TYPES (Thick 28px tiles with bold, clear vector icons)
      for (const plat of platformsRef.current) {
        if (plat.isCracked) continue;
        if (plat.y < state.cameraY - 40 || plat.y > state.cameraY + canvasHeight + 40) continue;

        ctx.save();
        const midX = plat.x + plat.width / 2;
        const midY = plat.y + plat.height / 2;

        // ----------------------------------------------------
        // TYPE 1: NITRO / ROCKET (THICK 28px WITH BOLD LIGHTNING BOLT)
        // ----------------------------------------------------
        if (plat.type === 'rocket') {
          const pulse = Math.sin(time * 0.008 + (plat.pulsePhase || 0)) * 0.3 + 0.7;

          ctx.shadowColor = '#06b6d4';
          ctx.shadowBlur = 6 * pulse;

          const rocketGrad = ctx.createLinearGradient(plat.x, plat.y, plat.x, plat.y + plat.height);
          rocketGrad.addColorStop(0, '#06b6d4');
          rocketGrad.addColorStop(0.5, '#3b82f6');
          rocketGrad.addColorStop(1, '#9333ea');
          ctx.fillStyle = rocketGrad;
          ctx.beginPath();
          ctx.roundRect(plat.x, plat.y, plat.width, plat.height, [8]);
          ctx.fill();

          ctx.strokeStyle = '#67e8f9';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Top Neon Gloss Line
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(plat.x + 4, plat.y + 1.5, plat.width - 8, 3);

          // Animated Twin Jet Thruster Flames below
          const flameH = 8 + Math.sin(time * 0.02) * 4;
          ctx.fillStyle = '#f43f5e';
          ctx.beginPath();
          ctx.moveTo(plat.x + 10, plat.y + plat.height);
          ctx.lineTo(plat.x + 16, plat.y + plat.height + flameH);
          ctx.lineTo(plat.x + 22, plat.y + plat.height);
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(plat.x + plat.width - 22, plat.y + plat.height);
          ctx.lineTo(plat.x + plat.width - 16, plat.y + plat.height + flameH);
          ctx.lineTo(plat.x + plat.width - 10, plat.y + plat.height);
          ctx.fill();

          // CRISP, BOLD VECTOR LIGHTNING BOLT ICON (LUCIDE ZAP STYLE)
          ctx.shadowColor = '#ffffff';
          ctx.shadowBlur = 10;
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.moveTo(midX + 3, plat.y + 4);
          ctx.lineTo(midX - 7, midY + 1);
          ctx.lineTo(midX - 1, midY + 1);
          ctx.lineTo(midX - 3, plat.y + plat.height - 4);
          ctx.lineTo(midX + 7, midY - 1);
          ctx.lineTo(midX + 1, midY - 1);
          ctx.closePath();
          ctx.fill();
        }

        // ----------------------------------------------------
        // TYPE 2: SPRING / SUPER BOUNCE (THICK 28px WITH BOLD UP-ARROW)
        // ----------------------------------------------------
        else if (plat.type === 'spring') {
          const pulse = Math.sin(time * 0.006 + (plat.pulsePhase || 0)) * 0.2 + 0.8;
          ctx.shadowColor = '#eab308';
          ctx.shadowBlur = 12 * pulse;

          const springGrad = ctx.createLinearGradient(plat.x, plat.y, plat.x, plat.y + plat.height);
          springGrad.addColorStop(0, '#fde047');
          springGrad.addColorStop(0.5, '#eab308');
          springGrad.addColorStop(1, '#ca8a04');
          ctx.fillStyle = springGrad;
          ctx.beginPath();
          ctx.roundRect(plat.x, plat.y, plat.width, plat.height, [8]);
          ctx.fill();

          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Top Gloss Line
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(plat.x + 4, plat.y + 1.5, plat.width - 8, 3);

          // CRISP, BOLD VECTOR ARROW-UP ICON (LUCIDE ARROW-UP STYLE)
          ctx.fillStyle = '#09090b';
          ctx.shadowBlur = 0;
          ctx.beginPath();
          ctx.moveTo(midX, plat.y + 4.5);
          ctx.lineTo(midX - 8, midY + 1.5);
          ctx.lineTo(midX - 3.5, midY + 1.5);
          ctx.lineTo(midX - 3.5, plat.y + plat.height - 4.5);
          ctx.lineTo(midX + 3.5, plat.y + plat.height - 4.5);
          ctx.lineTo(midX + 3.5, midY + 1.5);
          ctx.lineTo(midX + 8, midY + 1.5);
          ctx.closePath();
          ctx.fill();
        }

        // ----------------------------------------------------
        // TYPE 3: VANISHING / FRACTURED CRACKED TILE (28px THICK)
        // ----------------------------------------------------
        else if (plat.type === 'vanishing') {
          const vanishGrad = ctx.createLinearGradient(plat.x, plat.y, plat.x, plat.y + plat.height);
          vanishGrad.addColorStop(0, '#ef4444');
          vanishGrad.addColorStop(0.5, '#dc2626');
          vanishGrad.addColorStop(1, '#5c1010');
          ctx.fillStyle = vanishGrad;
          ctx.beginPath();
          ctx.roundRect(plat.x, plat.y, plat.width, plat.height, [7]);
          ctx.fill();

          ctx.strokeStyle = '#f87171';
          ctx.lineWidth = 2;
          ctx.stroke();

          // FRACTURE CRACK LINES ACROSS THE 28px THICK TILE
          ctx.strokeStyle = '#18181b';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          if (plat.cracks) {
            for (const crack of plat.cracks) {
              ctx.moveTo(plat.x + crack.x1, plat.y + crack.y1);
              ctx.lineTo(plat.x + crack.x2, plat.y + crack.y2);
            }
          }
          ctx.stroke();

          // Glowing glowing hot magma orange fracture highlights
          ctx.strokeStyle = '#fdba74';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          if (plat.cracks) {
            for (const crack of plat.cracks) {
              ctx.moveTo(plat.x + crack.x1 + 1, plat.y + crack.y1);
              ctx.lineTo(plat.x + crack.x2 + 1, plat.y + crack.y2);
            }
          }
          ctx.stroke();
        }

        // ----------------------------------------------------
        // TYPE 4: NORMAL STANDARD GUARANA GREEN TILE (28px THICK)
        // ----------------------------------------------------
        else {
          const normalGrad = ctx.createLinearGradient(plat.x, plat.y, plat.x, plat.y + plat.height);
          normalGrad.addColorStop(0, '#22c55e');
          normalGrad.addColorStop(0.6, '#15803d');
          normalGrad.addColorStop(1, '#14532d');
          ctx.fillStyle = normalGrad;
          ctx.beginPath();
          ctx.roundRect(plat.x, plat.y, plat.width, plat.height, [8]);
          ctx.fill();

          ctx.strokeStyle = '#4ade80';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Top Gloss Light line
          ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
          ctx.fillRect(plat.x + 4, plat.y + 2, plat.width - 8, 3);

          // Subtle Emerald Center Glow Dot
          ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
          ctx.beginPath();
          ctx.arc(midX, midY, 3, 0, Math.PI * 2);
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
      const p = playerRef.current;
      const charAvatar = p.avatar || 'guarana-original';
      const avatarImg = getAvatarImage(charAvatar);

      ctx.save();
      ctx.translate(p.x + p.width / 2, p.y + p.height / 2);

      if (p.isRocketFlying) {
        ctx.shadowColor = '#06b6d4';
        ctx.shadowBlur = 18;
      } else if (Math.abs(p.vx) > SUPER_JUMP_SPEED_THRESHOLD) {
        ctx.shadowColor = '#22c55e';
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

      ctx.restore(); // camera — soda is drawn in SCREEN space so it cannot leave the frame

      drawToxicSoda(
        ctx,
        state.liquidFill,
        canvasWidth,
        canvasHeight,
        time,
        toxicBubblesRef.current
      );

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
      if (state.isPaused) {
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

      animationFrameId = requestAnimationFrame(loop);
    };

    animationFrameId = requestAnimationFrame(loop);

    if (import.meta.env.DEV) {
      (window as unknown as { __icyTower?: unknown }).__icyTower = {
        getState: () => gameStateRef.current,
        getPlayer: () => playerRef.current,
      };
    }

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [onGameOver, user, globalTopScore, globalTopUser, tiltEnabled]);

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
            {isDesktop ? '← → / A D / Space' : '← → / A D / Tilt'}
          </span>
        </div>
        <div className="flex items-center space-x-1.5 bg-lime-500/15 text-lime-400 px-2.5 py-1 rounded-xl border border-lime-500/30 font-black text-[10px] uppercase">
          <Zap className="w-3 h-3 fill-lime-400" />
          <span>{isDesktop ? 'SPACE SKOK' : 'AUTO JUMP'}</span>
        </div>
      </div>
    </div>
  );
};
