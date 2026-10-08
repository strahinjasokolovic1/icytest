import React, { useEffect, useRef, useState } from 'react';
import { sound } from '../lib/audio';
import { getIsDesktopPlayfield } from '../lib/device';
import { useAutoJump } from '../lib/prefs';
import { User } from '../types';
import { SkinAvatar } from './SkinAvatar';
import { StartButton } from './StartButton';
import { StatPlate } from './StatPlate';
import { Brand } from './Brand';
import { preloadSkins } from '../lib/skins';
import { preloadPlatformSprites } from '../lib/platformSprites';
import { altitude01, drawBackground, drawWalls, initBackground } from '../lib/background';
import { S2S } from '../theme';
import { Volume2, VolumeX, Pause, Play, Zap, Home, ChevronLeft, ChevronRight, Compass } from 'lucide-react';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  ENGINE_VERSION,
  FIXED_DT,
  GAME,
  MAX_CANVAS_HEIGHT,
  MAX_PHYSICS_STEPS,
  SIM_VIEW,
  WALL_THICKNESS,
  GameWorld,
  InputRecorder,
  quantizeTilt,
  type GameEvent,
  type InputState,
  type RunRecording,
} from '../game';
import {
  createToxicBubbles,
  drawComboGauge,
  drawComboPopups,
  drawDeathTide,
  drawDebugOverlay,
  drawParticles,
  drawPauseOverlay,
  drawPlatforms,
  drawPlayer,
  drawTargetMarkers,
  pushComboPopup,
  spawnParticles,
  type ComboPopup,
  type Particle,
  type ToxicBubble,
} from '../game/render';

const TILT_FULL_GAMMA = 22;

interface IcyTowerCanvasProps {
  user: User | null;
  globalTopScore: number;
  globalTopUser: string;
  autoStart?: boolean;
  /** Platform-layout seed for this run, issued by the server with the run token. */
  seed: number;
  /** `recording` is what the server replays to compute the real score. */
  onGameOver: (score: number, maxFloor: number, maxCombo: number, recording: RunRecording) => void;
  onExitToMenu?: () => void;
  /** Starting a new run needs a new run token (and seed), so restarts go through the parent. */
  onRestartRequest?: () => void;
}

export const IcyTowerCanvas: React.FC<IcyTowerCanvasProps> = ({
  user,
  globalTopScore,
  globalTopUser,
  autoStart = false,
  seed,
  onGameOver,
  onExitToMenu,
  onRestartRequest,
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
  // Input log of the current run, and how it started; sent to the server at game over.
  const recorderRef = useRef(new InputRecorder());
  const runHeaderRef = useRef({ v: ENGINE_VERSION, seed, desktopStart: true });
  const onRestartRequestRef = useRef(onRestartRequest);
  onRestartRequestRef.current = onRestartRequest;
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

  const addParticles = (
    x: number,
    y: number,
    color: string,
    count: number = 8,
    isRocket: boolean = false,
    isShards: boolean = false
  ) => spawnParticles(particlesRef.current, x, y, color, count, isRocket, isShards);

  const triggerComboPopup = (text: string, bonusScore: number, x: number, y: number, color?: string) =>
    pushComboPopup(comboPopupsRef.current, text, bonusScore, x, y, color);

  // Start game
  const startGame = () => {
    toxicBubblesRef.current = createToxicBubbles();
    particlesRef.current = [];
    comboPopupsRef.current = [];
    const desktopStart = isDesktopRef.current;
    worldRef.current.reset({
      avatar: user?.avatar || 'default',
      desktopStart,
      seed,
    });
    recorderRef.current = new InputRecorder();
    runHeaderRef.current = { v: ENGINE_VERSION, seed, desktopStart };
    gameStateRef.current.isPlaying = true;
    gameStateRef.current.isPaused = false;
    setIsPlaying(true);
    setIsPaused(false);
    setCurrentScore(0);
    setCurrentFloor(0);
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
        nextHeight = Math.min(MAX_CANVAS_HEIGHT, Math.round(CANVAS_WIDTH / displayAspect));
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
        // A new run needs a fresh run token and seed from the server.
        onRestartRequestRef.current?.();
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

    // The simulation always uses a 640-high view (SIM_VIEW). A taller phone canvas
    // draws the extra height above it, so the liquid (the death line) stays at the
    // bottom of the screen and the player just sees more of the tower ahead.
    const viewCameraY = (world: GameWorld) =>
      world.cameraY - Math.max(0, canvasSizeRef.current.height - SIM_VIEW.height);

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
            player.y - viewCameraY(world)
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
          triggerComboPopup('NITRO! +2000', 2000, player.x, player.y - viewCameraY(world), S2S.yellow);
          break;
        }
        case 'spring': {
          sound.playSuperJump(3);
          addParticles(event.x, event.y, S2S.yellow, 16);
          triggerComboPopup('SUPER JUMP!', 300, player.x, player.y - viewCameraY(world), S2S.yellow);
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
          onGameOver(world.score, world.maxFloorReached, world.maxCombo, {
            header: runHeaderRef.current,
            inputs: recorderRef.current.toArray(),
          });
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

        const input: InputState = {
          left: !!(keysRef.current['ArrowLeft'] || keysRef.current['KeyA'] || touchLeftRef.current),
          right: !!(keysRef.current['ArrowRight'] || keysRef.current['KeyD'] || touchRightRef.current),
          tilt: quantizeTilt(tiltEnabledRef.current, tiltAngleRef.current),
          jump:
            !!keysRef.current['Space'] ||
            !!keysRef.current['KeyW'] ||
            !!keysRef.current['ArrowUp'],
          autoJump: !isDesktopRef.current || autoJumpRef.current,
        };
        // Record exactly what the engine gets, before it gets it.
        recorderRef.current.push(input);
        const events = world.step(input);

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
      const reducedMotion =
        typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      ctx.clearRect(0, 0, canvasWidth, canvasHeight);
      const renderCameraY = viewCameraY(world);

      // Background: blue paper that darkens to black as the climb progresses
      const wallColor = drawBackground(
        ctx,
        canvasWidth,
        canvasHeight,
        renderCameraY,
        altitude01(world.maxFloorReached),
        time,
        reducedMotion
      );
      drawWalls(ctx, canvasWidth, canvasHeight, WALL_THICKNESS, wallColor);

      // World space: everything below scrolls with the camera
      ctx.save();
      ctx.translate(0, -renderCameraY);
      drawTargetMarkers(ctx, canvasWidth, {
        playerMaxFloor: user?.maxFloor ?? 0,
        globalTopScore,
        globalTopUser,
      });
      drawPlatforms(ctx, world.platforms, renderCameraY, canvasHeight, time, reducedMotion);
      drawParticles(ctx, particlesRef.current, visualScale);
      drawPlayer(ctx, world.player);
      ctx.restore();

      // Screen space overlays
      drawDeathTide(ctx, canvasWidth, canvasHeight, toxicBubblesRef.current, time, reducedMotion);
      drawComboGauge(ctx, world.comboGauge, canvasWidth, time, reducedMotion);
      drawComboPopups(ctx, comboPopupsRef.current, visualScale);
      if (flow.isPaused) drawPauseOverlay(ctx, canvasWidth, canvasHeight);
      if (debugRef.current) drawDebugOverlay(ctx, world.getDebugInfo());

      animationFrameId = requestAnimationFrame(loop);
    };

    animationFrameId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [onGameOver, user, globalTopScore, globalTopUser]);

  const iconBtn = 's2s-btn sm:!p-2.5 s2s-focus flex items-center gap-1';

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
          <StatPlate
            label="REZULTAT"
            value={currentScore}
            plateClassName="s2s-tilt-a"
            innerClassName="px-3 py-1 sm:px-4 sm:py-1.5"
            labelClassName="text-[9px] sm:text-[10px] text-s2s-blue"
            valueClassName="text-base sm:text-xl tracking-tight tabular-nums"
          />

          <StatPlate
            label="SPRAT"
            value={currentFloor}
            plateClassName="s2s-plate--y s2s-tilt-b"
            innerClassName="px-3 py-1 sm:px-4 sm:py-1.5"
            labelClassName="text-[9px] sm:text-[10px] text-s2s-blue"
            valueClassName="text-base sm:text-xl tracking-tight"
          />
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
              : 'w-full h-full object-contain block'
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

            {/* After a run, a new one needs a new run token (and seed) from the parent. */}
            <StartButton onClick={onRestartRequest ?? startGame} className="w-full max-w-xs" />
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
