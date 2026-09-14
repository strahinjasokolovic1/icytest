import React, { useEffect, useRef, useState, useCallback } from 'react';
import { sound } from '../lib/audio';
import { User } from '../types';
import { GuaranaAvatar } from './GuaranaAvatar';
import { getAvatarImage } from '../lib/avatarImages';
import { Volume2, VolumeX, Pause, Play, Smartphone, Keyboard, Zap, Home, ChevronLeft, ChevronRight, Compass } from 'lucide-react';

const CANVAS_WIDTH = 480;
const CANVAS_HEIGHT = 640;
const LIQUID_HEIGHT = 100;
const LIQUID_SURFACE_Y = CANVAS_HEIGHT - LIQUID_HEIGHT;
const TILE_SIZE = 32;
const TILE_CORNER_RADIUS = 5;
const GROUND_Y = LIQUID_SURFACE_Y - TILE_SIZE - 12;
const FLOOR_HEIGHT = 120;
const FLOOR_GAP = FLOOR_HEIGHT;
const PLAYER_SIZE = 48;
const TILE_COUNT_START = 5;
const TILE_COUNT_MID = 4;
const TILE_COUNT_LATE = 3;
const TILE_COUNT_MID_FROM_FLOOR = 22;
const TILE_COUNT_LATE_FROM_FLOOR = 48;
const WALL_BOUNCE_MULT = 1.18;
const SPEED_CAP = 16;
const MAX_BASE_SPEED = 7;
const ACCEL = 0.85;
const FRICTION = 0.88;
const SUPER_RUN_DECAY = 0.96;
const ROCKET_MAX_SPEED = 11.5;
const GRAVITY = 0.5;
const BASE_JUMP = 10;
const JUMP_BOOST_K = 0.5;
const JUMP_SUPER_K = 0.05;
const FLIP_DEG_PER_FRAME = 18;
const FLIP_DEG_FAST = 32;
const CRUMBLE_DURATION = 36;
const NORMAL_TILE_MAX_LANDS = 3;
const COMBO_GAUGE_MAX = 100;
const COMBO_DRAIN = 0.4;
const COMBO_LABEL_FRAMES = 60;
const COMBO_GAIN_PER_FLOOR = 20;
const COMBO_LOSS_SMALL_JUMP = 30;
const TILT_DEADZONE = 0.09;
const TILT_FULL_GAMMA = 22;
const LIVE_FLOOR_AHEAD = 28;

export function getIsDesktopPlayfield() {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  return !coarse && window.innerWidth >= 1024;
}

function floorWorldY(floor: number) {
  return GROUND_Y - floor * FLOOR_GAP;
}

function platformTileCount(floor: number) {
  if (floor >= TILE_COUNT_LATE_FROM_FLOOR) return TILE_COUNT_LATE;
  if (floor >= TILE_COUNT_MID_FROM_FLOOR) return TILE_COUNT_MID;
  return TILE_COUNT_START;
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

export type PlatformType = 'normal' | 'vanishing' | 'spring' | 'rocket';

const TILE_SRC: Record<PlatformType, string> = {
  normal: '/tiles/normal.png',
  vanishing: '/tiles/vanishing.png',
  spring: '/tiles/spring.png',
  rocket: '/tiles/rocket.png',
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

interface ComboGauge {
  value: number;
  max: number;
  comboCount: number;
  labelText: string;
  displayTimer: number;
}

interface Platform {
  floor: number;
  x: number;
  y: number;
  width: number;
  height: number;
  type: PlatformType;
  tiles: number;
  isCracked?: boolean;
  pulsePhase?: number;
  landCount: number;
  isCrumbling: boolean;
  crumbleTimer: number;
}

function evaluateComboText(floors: number): string {
  if (floors >= 10) return 'HYPER!';
  if (floors >= 8) return 'SUPER!';
  if (floors >= 6) return 'GREAT!';
  if (floors >= 4) return 'SWEET!';
  if (floors >= 2) return 'GOOD!';
  return '';
}

function jumpImpulse(speedAbs: number) {
  return BASE_JUMP + JUMP_BOOST_K * speedAbs + JUMP_SUPER_K * speedAbs * speedAbs;
}

function intervalOverlap(aX: number, aW: number, bX: number, bW: number) {
  return Math.min(aX + aW, bX + bW) - Math.max(aX, bX);
}

function clampHorizontalOverlap(
  x: number,
  width: number,
  prevX: number,
  prevW: number,
  playLeft: number,
  maxX: number
) {
  x = Math.max(playLeft, Math.min(maxX, Math.floor(x)));
  if (intervalOverlap(prevX, prevW, x, width) <= TILE_SIZE) return x;

  const rightX = Math.max(playLeft, Math.min(maxX, prevX + prevW - TILE_SIZE));
  const leftX = Math.max(playLeft, Math.min(maxX, prevX + TILE_SIZE - width));
  const rightOverlap = intervalOverlap(prevX, prevW, rightX, width);
  const leftOverlap = intervalOverlap(prevX, prevW, leftX, width);

  if (rightOverlap <= TILE_SIZE && leftOverlap <= TILE_SIZE) {
    return Math.abs(rightX - x) <= Math.abs(leftX - x) ? rightX : leftX;
  }
  if (rightOverlap <= TILE_SIZE) return rightX;
  if (leftOverlap <= TILE_SIZE) return leftX;
  return rightOverlap <= leftOverlap ? rightX : leftX;
}

function createFloorPlatform(floor: number, prev?: Platform | null): Platform {
  const playLeft = 28;
  const playRight = CANVAS_WIDTH - 28;
  const tiles = platformTileCount(floor);
  const width = tiles * TILE_SIZE;
  const maxX = playRight - width;
  const y = floorWorldY(floor);

  let x: number;
  if (floor <= 14) {
    const band = Math.max(8, Math.floor((maxX - playLeft) * 0.38));
    if (floor % 2 === 1) {
      x = playLeft + Math.floor(Math.random() * band);
    } else {
      x = maxX - Math.floor(Math.random() * band);
    }
  } else {
    x = Math.floor(playLeft + Math.random() * Math.max(8, maxX - playLeft));
  }

  if (prev && prev.floor > 0) {
    x = clampHorizontalOverlap(x, width, prev.x, prev.width, playLeft, maxX);
  }

  let type: PlatformType = 'normal';
  const rand = Math.random();
  if (floor > 4 && rand < 0.038) {
    type = 'rocket';
  } else if (floor > 3 && rand >= 0.038 && rand < 0.18) {
    type = 'spring';
  } else if (floor > 5 && rand >= 0.18 && rand < 0.36) {
    type = 'vanishing';
  }

  return {
    floor,
    x,
    y,
    width,
    height: TILE_SIZE,
    tiles,
    type,
    pulsePhase: Math.random() * Math.PI * 2,
    landCount: 0,
    isCrumbling: false,
    crumbleTimer: CRUMBLE_DURATION,
  };
}

function emptyComboGauge(): ComboGauge {
  return {
    value: 0,
    max: COMBO_GAUGE_MAX,
    comboCount: 0,
    labelText: '',
    displayTimer: 0,
  };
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
    score: 0,
    currentFloor: 0,
    maxFloorReached: 0,
    combo: 0,
    maxCombo: 0,
    lastLandedFloor: 0,
    lastLandTime: 0,
    cameraY: 0,
    targetCameraY: 0,
    timeElapsed: 0,
    rocketFlightTimer: 0,
    comboGauge: emptyComboGauge(),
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
    vy: 0,
    isGrounded: true,
    facingRight: true,
    isRocketFlying: false,
    rotation: 0,
    isFlipping: false,
    flipRate: FLIP_DEG_PER_FRAME,
    glowTier: 0,
    startJumpY: GROUND_Y - PLAYER_SIZE,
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
  const comboPopupsRef = useRef<ComboPopup[]>([]);
  const toxicBubblesRef = useRef<ToxicBubble[]>([]);
  const keysRef = useRef<Record<string, boolean>>({});
  const tileImagesRef = useRef<Record<PlatformType, HTMLImageElement> | null>(null);
  const nextFloorRef = useRef(1);
  if (!tileImagesRef.current && typeof Image !== 'undefined') {
    tileImagesRef.current = createTileImages();
  }

  const initPlatforms = useCallback(() => {
    const playLeft = 28;
    const playRight = CANVAS_WIDTH - 28;
    const groundTiles = Math.max(5, Math.floor((playRight - playLeft) / TILE_SIZE));
    const groundWidth = groundTiles * TILE_SIZE;
    const plats: Platform[] = [
      {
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
      },
    ];

    for (let f = 1; f <= LIVE_FLOOR_AHEAD; f++) {
      plats.push(createFloorPlatform(f, plats[plats.length - 1]));
    }
    nextFloorRef.current = LIVE_FLOOR_AHEAD + 1;
    platformsRef.current = plats;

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
      timeElapsed: 0,
      rocketFlightTimer: 0,
      comboGauge: emptyComboGauge(),
    };

    const desktopStart = isDesktopRef.current;
    playerRef.current = {
      x: 220,
      y: GROUND_Y - PLAYER_SIZE,
      width: PLAYER_SIZE,
      height: PLAYER_SIZE,
      vx: 0,
      vy: desktopStart ? 0 : -jumpImpulse(0),
      isGrounded: desktopStart,
      facingRight: true,
      isRocketFlying: false,
      rotation: 0,
      isFlipping: false,
      flipRate: FLIP_DEG_PER_FRAME,
      glowTier: 0,
      startJumpY: GROUND_Y - PLAYER_SIZE,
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
      const gauge = state.comboGauge;

      if (state.isPlaying && !state.isPaused) {
        physicsAccumulator += frameDt;
      } else {
        physicsAccumulator = 0;
      }

      // Physics stays locked at 60 Hz so FPS never changes jump height or tunneling.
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

        const left = keysRef.current['ArrowLeft'] || keysRef.current['KeyA'] || touchLeftRef.current;
        const right = keysRef.current['ArrowRight'] || keysRef.current['KeyD'] || touchRightRef.current;
        const tiltVal = tiltEnabledRef.current ? tiltAngleRef.current : 0;
        const pushingLeft = left || tiltVal < -TILT_DEADZONE;
        const pushingRight = right || tiltVal > TILT_DEADZONE;
        const tiltMag = Math.abs(tiltVal);
        const speedCap = player.isRocketFlying ? Math.max(ROCKET_MAX_SPEED, SPEED_CAP) : SPEED_CAP;

        const applyRunAccel = (dir: -1 | 1, amount: number) => {
          if (dir < 0 && player.vx > -MAX_BASE_SPEED) {
            player.vx -= amount;
          } else if (dir > 0 && player.vx < MAX_BASE_SPEED) {
            player.vx += amount;
          }
        };

        if (tiltMag > TILT_DEADZONE) {
          const smoothTilt = Math.sign(tiltVal) * Math.pow(tiltMag, 1.12);
          applyRunAccel(smoothTilt < 0 ? -1 : 1, Math.abs(smoothTilt) * ACCEL);
          player.facingRight = tiltVal > 0;
        } else if (pushingLeft) {
          applyRunAccel(-1, ACCEL);
          player.facingRight = false;
        } else if (pushingRight) {
          applyRunAccel(1, ACCEL);
          player.facingRight = true;
        } else {
          player.vx *= player.isRocketFlying ? 0.965 : FRICTION;
          if (Math.abs(player.vx) > MAX_BASE_SPEED) {
            player.vx *= SUPER_RUN_DECAY;
          }
        }

        if (Math.abs(player.vx) > speedCap) {
          player.vx = Math.sign(player.vx) * speedCap;
        }

        const applySpeedJump = (withParticles: boolean) => {
          const speedAbs = Math.abs(player.vx);
          player.vy = -jumpImpulse(speedAbs);
          player.isGrounded = false;
          player.startJumpY = player.y;

          const predictedFloors = Math.floor((player.vy * player.vy) / (2 * GRAVITY) / FLOOR_HEIGHT);
          if (predictedFloors >= 4) {
            player.isFlipping = true;
            player.flipRate = predictedFloors >= 8 ? FLIP_DEG_FAST : FLIP_DEG_PER_FRAME;
            player.glowTier = predictedFloors >= 8 ? 2 : 1;
            sound.playSuperJump(gauge.comboCount);
            if (withParticles) {
              addParticles(player.x + player.width / 2, player.y + player.height, '#facc15', 14);
            }
          } else {
            player.isFlipping = false;
            player.rotation = 0;
            player.flipRate = FLIP_DEG_PER_FRAME;
            player.glowTier = 0;
            sound.playJump(Math.min(1, speedAbs / MAX_BASE_SPEED));
            if (withParticles) {
              addParticles(player.x + player.width / 2, player.y + player.height, '#84cc16', 7);
            }
          }
        };

        if (state.rocketFlightTimer > 0) {
          state.rocketFlightTimer -= dt;
          player.isRocketFlying = true;
          player.vy = -20.5;
          player.isGrounded = false;
          player.isFlipping = true;

          addParticles(player.x + 8, player.y + player.height, '#06b6d4', 2, true);
          addParticles(player.x + player.width - 8, player.y + player.height, '#f43f5e', 2, true);
          addParticles(player.x + player.width / 2, player.y + player.height + 4, '#fbbf24', 2, true);
        } else {
          player.isRocketFlying = false;
          player.vy += GRAVITY;
        }

        if (player.isFlipping) {
          player.rotation += player.flipRate || FLIP_DEG_PER_FRAME;
          if (player.rotation >= 360) player.rotation -= 360;
        } else {
          player.rotation = 0;
        }

        if (gauge.value > 0) {
          gauge.value = Math.max(0, gauge.value - COMBO_DRAIN);
          if (gauge.value === 0) {
            gauge.comboCount = 0;
            state.combo = 0;
          }
        }
        if (gauge.displayTimer > 0) {
          gauge.displayTimer -= 1;
        }

        const prevFeet = player.y + player.height;
        player.x += player.vx;
        player.y += player.vy;
        const playerFeet = player.y + player.height;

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
              '#facc15',
              8
            );
          }

          const bounced = Math.min(SPEED_CAP, incomingSpeed * WALL_BOUNCE_MULT);
          player.vx = hitLeft ? bounced : -bounced;
          player.facingRight = hitLeft;
        } else if (player.x < leftWall) {
          player.x = leftWall;
        } else if (player.x > rightWall) {
          player.x = rightWall;
        }

        player.isGrounded = false;
        if (player.vy > 0 && state.rocketFlightTimer <= 0) {
          for (const plat of platformsRef.current) {
            if (plat.isCracked || plat.isCrumbling) continue;

            if (
              player.x + player.width > plat.x &&
              player.x < plat.x + plat.width &&
              playerFeet >= plat.y &&
              prevFeet <= plat.y + plat.height + Math.max(player.vy, 1)
            ) {
              player.y = plat.y - player.height;
              player.isGrounded = true;
              player.isFlipping = false;
              player.rotation = 0;
              player.glowTier = 0;

              const floorsJumped = Math.max(
                0,
                Math.floor((player.startJumpY - player.y) / FLOOR_HEIGHT)
              );

              if (plat.type === 'normal' && plat.floor !== 0) {
                plat.landCount += 1;
                if (plat.landCount >= NORMAL_TILE_MAX_LANDS && !plat.isCrumbling) {
                  sound.playPlatformBreak();
                  for (const below of platformsRef.current) {
                    if (below.floor <= plat.floor && !below.isCrumbling) {
                      below.isCrumbling = true;
                      below.crumbleTimer = CRUMBLE_DURATION;
                    }
                  }
                }
              }

              if (floorsJumped >= 2) {
                gauge.comboCount += floorsJumped;
                gauge.value = Math.min(gauge.max, gauge.value + floorsJumped * COMBO_GAIN_PER_FLOOR);
                gauge.labelText = evaluateComboText(floorsJumped);
                gauge.displayTimer = COMBO_LABEL_FRAMES;
                state.combo = gauge.comboCount;
                if (gauge.comboCount > state.maxCombo) {
                  state.maxCombo = gauge.comboCount;
                }
                const bonusPoints = floorsJumped * 150 * gauge.comboCount;
                state.score += bonusPoints;
                triggerComboPopup(
                  `${gauge.labelText} +${bonusPoints}`,
                  bonusPoints,
                  player.x,
                  player.y - state.cameraY
                );
                sound.playCombo(floorsJumped);
              } else if (floorsJumped <= 1) {
                gauge.value = Math.max(0, gauge.value - COMBO_LOSS_SMALL_JUMP);
                if (gauge.value === 0) {
                  gauge.comboCount = 0;
                  state.combo = 0;
                }
                if (plat.floor > state.lastLandedFloor) {
                  state.score += 10;
                }
              }

              state.lastLandTime = state.timeElapsed;
              state.lastLandedFloor = plat.floor;
              if (plat.floor > state.maxFloorReached) {
                state.maxFloorReached = plat.floor;
                state.currentFloor = plat.floor;
              }

              if (plat.type === 'rocket') {
                sound.playRocketLaunch();
                state.score += 2000;
                state.rocketFlightTimer = 1.35;
                player.vy = -23.5;
                player.isGrounded = false;
                player.isFlipping = true;
                player.flipRate = FLIP_DEG_FAST;
                player.glowTier = 2;
                player.startJumpY = player.y;
                addParticles(plat.x + plat.width / 2, plat.y, '#06b6d4', 8, true);
                addParticles(plat.x + plat.width / 2, plat.y, '#ec4899', 6, true);
                addParticles(plat.x + plat.width / 2, plat.y, '#fbbf24', 6, true);
                triggerComboPopup('NITRO! +2000', 2000, player.x, player.y - state.cameraY, '#06b6d4');
              } else if (plat.type === 'spring') {
                player.vy = -17.8;
                player.isGrounded = false;
                player.isFlipping = true;
                player.flipRate = FLIP_DEG_PER_FRAME;
                player.glowTier = 1;
                player.startJumpY = player.y;
                sound.playSuperJump(3);
                addParticles(player.x + player.width / 2, plat.y, '#f59e0b', 16);
                triggerComboPopup('SUPER JUMP!', 300, player.x, player.y - state.cameraY, '#eab308');
              } else if (plat.type === 'vanishing') {
                plat.isCracked = true;
                sound.playPlatformBreak();
                addParticles(plat.x + plat.width / 2, playerFeet, '#ef4444', 12, false, true);
                addParticles(plat.x + plat.width * 0.25, playerFeet, '#f97316', 8, false, true);
                addParticles(plat.x + plat.width * 0.75, playerFeet, '#7f1d1d', 8, false, true);
                applySpeedJump(false);
              } else {
                applySpeedJump(true);
              }

              break;
            }
          }
        }

        const playerFloorEst = Math.max(0, Math.round((GROUND_Y - player.y) / FLOOR_GAP));
        while (nextFloorRef.current <= playerFloorEst + LIVE_FLOOR_AHEAD) {
          const prevPlat = platformsRef.current.find((p) => p.floor === nextFloorRef.current - 1) ?? null;
          platformsRef.current.push(createFloorPlatform(nextFloorRef.current, prevPlat));
          nextFloorRef.current += 1;
        }

        const cullY = state.cameraY + canvasHeight + 50;
        platformsRef.current = platformsRef.current.filter((plat) => {
          if (plat.isCracked) return false;
          if (plat.isCrumbling) {
            plat.crumbleTimer -= 1;
            if (plat.crumbleTimer <= 0) {
              addParticles(plat.x + plat.width / 2, plat.y, '#ef4444', 10, false, true);
              return false;
            }
          }
          return plat.y < cullY;
        });

        const targetCamY = Math.min(0, player.y - canvasHeight * 0.42);
        if (targetCamY < state.cameraY) {
          state.cameraY += (targetCamY - state.cameraY) * 0.16;
        }

        const liquidTopWorld = state.cameraY + canvasHeight - LIQUID_HEIGHT;
        if (player.y + player.height * 0.45 > liquidTopWorld) {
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

      // DRAW PLATFORMS as whole tile sprites
      const tileImages = tileImagesRef.current;
      for (const plat of platformsRef.current) {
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
      const p = playerRef.current;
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
      } else if (p.glowTier >= 1 || Math.abs(p.vx) > MAX_BASE_SPEED) {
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
