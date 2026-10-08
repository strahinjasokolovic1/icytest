import React, { useEffect, useState, useCallback } from 'react';
import { AuthModal } from './components/AuthModal';
import { IcyTowerCanvas } from './components/IcyTowerCanvas';
import { Leaderboard } from './components/Leaderboard';
import { UserProfileCard } from './components/UserProfileCard';
import { Viewport } from './components/Viewport';
import { useFitViewport } from './lib/useFitViewport';
import { GameOverModal } from './components/GameOverModal';
import { User } from './types';
import { fetchLeaderboard, fetchUserByCode, startGameRun } from './lib/gameClient';
import { flushPendingScores } from './lib/pendingScore';
import { hasSupabaseConfig } from './lib/supabaseClient';
import { setSessionToken } from './lib/session';
import { randomSeed, type RunRecording } from './game';

const GLOBAL_TOP_CACHE_MS = 10_000;
let globalTopCache: { data: Awaited<ReturnType<typeof fetchLeaderboard>>; expiresAt: number } | null = null;

async function fetchLeaderboardCached() {
  if (globalTopCache && globalTopCache.expiresAt > Date.now()) {
    return globalTopCache.data;
  }
  const data = await fetchLeaderboard();
  globalTopCache = { data, expiresAt: Date.now() + GLOBAL_TOP_CACHE_MS };
  return data;
}

const DEV_GUEST: User = {
  id: 'dev-guest',
  userCode: 'DEV-PLAY',
  username: 'Dev',
  avatar: 'default',
  highScore: 0,
  maxFloor: 0,
  maxCombo: 0,
  createdAt: new Date().toISOString(),
};

function isLocalDevPlay() {
  return (
    import.meta.env.DEV &&
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('play') === '1'
  );
}

export default function App() {
  const devPlay = isLocalDevPlay();
  const [user, setUser] = useState<User | null>(devPlay ? DEV_GUEST : null);
  const [userRank, setUserRank] = useState<number | null>(null);
  const [loadingUser, setLoadingUser] = useState(!devPlay);

  // Global top score stats for in-game target marker
  const [globalTopScore, setGlobalTopScore] = useState(0);
  const [globalTopUser, setGlobalTopUser] = useState('');

  // Game session & screen flow state
  const [isGameActive, setIsGameActive] = useState(devPlay);
  const [gameSessionKey, setGameSessionKey] = useState(0);

  // Per-run anti-cheat token: fetched before a run is allowed to start (see beginRun).
  const [runToken, setRunToken] = useState<string | null>(null);
  // Platform seed for the current run (signed into runToken by the server).
  const [runSeed, setRunSeed] = useState<number>(() => randomSeed());
  const [startingRun, setStartingRun] = useState(false);
  const [runStartError, setRunStartError] = useState<string | null>(null);

  // Game over state
  const [gameOverStats, setGameOverStats] = useState<{
    score: number;
    maxFloor: number;
    maxCombo: number;
    recording: RunRecording;
  } | null>(null);

  // Refresh user data from backend
  const fetchUserData = useCallback(async (code: string) => {
    try {
      const data = await fetchUserByCode(code);
      if (data.user) {
        setUser(data.user);
        setUserRank(data.rank);
      } else {
        localStorage.removeItem('icy_tower_user_code');
        setUser(null);
      }
    } catch {
      // API error
    } finally {
      setLoadingUser(false);
    }
  }, []);

  // Fetch top global score
  const fetchGlobalTop = useCallback(async () => {
    try {
      const data = await fetchLeaderboardCached();
      if (data.leaderboard.length > 0) {
        const top = data.leaderboard[0];
        setGlobalTopScore(top.highScore);
        setGlobalTopUser(top.username);
      }
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    if (devPlay) {
      setLoadingUser(false);
      return;
    }

    if (!hasSupabaseConfig()) {
      setLoadingUser(false);
      return;
    }

    const savedCode = localStorage.getItem('icy_tower_user_code');
    // Ignore leftover codes from the old local/Firebase demo (GUA-...).
    if (savedCode && !savedCode.toUpperCase().startsWith('GUA-')) {
      // Resend runs that could not be delivered earlier, then load the fresh profile.
      void flushPendingScores().finally(() => fetchUserData(savedCode));
    } else {
      localStorage.removeItem('icy_tower_user_code');
      setLoadingUser(false);
    }
    fetchGlobalTop();
  }, [devPlay, fetchUserData, fetchGlobalTop]);

  const handleAuthSuccess = (newUser: User) => {
    setUser(newUser);
    fetchUserData(newUser.userCode);
    fetchGlobalTop();
  };

  const handleLogout = () => {
    localStorage.removeItem('icy_tower_user_code');
    setSessionToken(null);
    setUser(null);
    setUserRank(null);
  };

  // Starts a run from the main menu or the game-over modal. A run token is
  // required (see game-api's anti-cheat design): without one, submit-score
  // has nothing to check, so a failed fetch blocks the run rather than
  // silently starting it — a soft fallback would be a standing bypass, not
  // a degradation limited to real network problems.
  const beginRun = useCallback(async () => {
    if (devPlay) {
      // Local dev play: nothing is submitted, so any seed will do.
      setRunSeed(randomSeed());
      setGameOverStats(null);
      setGameSessionKey((k) => k + 1);
      setIsGameActive(true);
      return;
    }
    if (!user || startingRun) return;
    setStartingRun(true);
    setRunStartError(null);
    try {
      let result;
      try {
        result = await startGameRun(user.userCode);
      } catch {
        // One quiet retry for a transient blip before surfacing an error.
        await new Promise((resolve) => setTimeout(resolve, 500));
        result = await startGameRun(user.userCode);
      }
      setRunToken(result.runToken);
      setRunSeed(result.seed);
      setGameOverStats(null);
      setGameSessionKey((k) => k + 1);
      setIsGameActive(true);
    } catch {
      setRunStartError('Nije moguće započeti partiju. Proverite konekciju i pokušajte ponovo.');
    } finally {
      setStartingRun(false);
    }
  }, [devPlay, user, startingRun]);

  // Game ended
  const handleGameOver = (score: number, maxFloor: number, maxCombo: number, recording: RunRecording) => {
    setGameOverStats({ score, maxFloor, maxCombo, recording });
  };

  // Return to main menu
  const handleReturnToMenu = () => {
    setGameOverStats(null);
    setIsGameActive(false);
    fetchGlobalTop();
    if (user) {
      fetchUserData(user.userCode);
    }
  };

  // Must keep a stable identity: GameOverModal depends on it, and a new one per render
  // would resend the score after every setUser.
  const handleScoreSubmitted = useCallback(
    (updatedUser: User) => {
      setUser(updatedUser);
      fetchGlobalTop();
    },
    [fetchGlobalTop]
  );

  const fit = useFitViewport();
  const shell = (node: React.ReactNode) => <Viewport fit={fit}>{node}</Viewport>;

  if (!hasSupabaseConfig()) {
    return shell(
      <div className="h-full bg-s2s-blue flex items-center justify-center p-6 text-center text-white font-body">
        <div className="max-w-md space-y-3">
          <p className="text-s2s-yellow font-display font-black uppercase tracking-wider text-2xl s2s-tilt-a [-webkit-text-stroke:2px_#000] [paint-order:stroke_fill]">Nedostaje konfiguracija</p>
          <p className="text-sm text-white/90 font-bold">
            Konfiguracija za ovaj deploy nije učitana. Proveri environment variables na hostingu i uradi novi deploy.
          </p>
        </div>
      </div>
    );
  }

  if (loadingUser) {
    return shell(
      <div className="h-full bg-s2s-blue flex items-center justify-center text-white font-display text-sm">
        <div className="flex flex-col items-center space-y-3">
          <img src={`${import.meta.env.BASE_URL}decor/lightning-02.svg`} alt="" className="w-14 h-auto animate-pulse" />
          <span className="font-black uppercase tracking-wider">Učitavanje...</span>
        </div>
      </div>
    );
  }

  // If user is not logged in, show dedicated standalone Authentication Screen
  if (!user) {
    return shell(<AuthModal onSuccess={handleAuthSuccess} />);
  }

  return shell(
    <div className="h-full flex flex-col overflow-hidden bg-s2s-blue text-white font-body antialiased selection:bg-s2s-yellow selection:text-black">
      {/* Header (Hidden while in dedicated game mode) */}
      {!isGameActive && (
        <header className="bg-s2s-blue-dark shrink-0 z-30">
          <div className="border-b-[3px] border-s2s-ink">
            <div className={`max-w-[1000px] mx-auto px-4 flex items-center justify-between ${fit.scaled ? 'py-3' : 'py-2'}`}>
              <img src={`${import.meta.env.BASE_URL}branding/fonis.svg`} alt="FONIS" className={`${fit.scaled ? 'h-14' : 'h-10'} w-auto object-contain`} />
              <a
                href="https://s2s.fonis.rs"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="S2S sajt"
                className="s2s-focus transition-transform duration-200 hover:-translate-y-0.5 hover:rotate-[-3deg]"
              >
                <img src={`${import.meta.env.BASE_URL}branding/s2s.svg`} alt="S2S" className={`${fit.scaled ? 'h-16' : 'h-12'} w-auto object-contain`} />
              </a>
            </div>
          </div>
        </header>
      )}

      {/* Main Container */}
      <main className="w-full flex-1 min-h-0 flex flex-col">
        {/* Game Active Mode: Dedicated Game Screen */}
        {isGameActive ? (
          <div className="w-full flex-1 min-h-0 flex flex-col items-stretch animate-fade-in">
            <IcyTowerCanvas
              key={gameSessionKey}
              user={user}
              globalTopScore={globalTopScore}
              globalTopUser={globalTopUser}
              autoStart={true}
              seed={runSeed}
              onGameOver={handleGameOver}
              onExitToMenu={handleReturnToMenu}
              onRestartRequest={beginRun}
            />
          </div>
        ) : (
          /* Main Menu Layout: Start Game Hero Card (Left) + Leaderboard (Right) */
          <div
            className={`flex-1 min-h-0 w-full max-w-[1000px] mx-auto ${
              fit.scaled ? 'flex flex-row gap-6 p-6' : 'flex flex-col gap-4 p-3 pb-6 overflow-y-auto'
            }`}
          >
            {/* Left Column: Start Game Hero Launcher */}
            <div className={fit.scaled ? 'w-[62%] min-h-0' : 'shrink-0'}>
              {runStartError && (
                <div className="mb-3 bg-s2s-error text-white border-[3px] border-s2s-ink p-3 text-xs font-body font-bold text-center">
                  {runStartError}
                </div>
              )}
              <UserProfileCard
                user={user}
                rank={userRank}
                onLogout={handleLogout}
                onPlay={beginRun}
                onUserUpdated={(updatedUser) => {
                  setUser(updatedUser);
                  fetchGlobalTop();
                }}
              />
            </div>

            {/* Right Column: Leaderboard */}
            <div className={fit.scaled ? 'flex-1 min-w-0 min-h-0' : 'h-[340px] shrink-0'}>
              <Leaderboard currentUser={user} currentRank={userRank} onRefresh={fetchGlobalTop} />
            </div>
          </div>
        )}

      </main>

      {/* Game Over Modal (With Menu and Repeat buttons) */}
      {gameOverStats && runToken && (
        <GameOverModal
          score={gameOverStats.score}
          maxFloor={gameOverStats.maxFloor}
          maxCombo={gameOverStats.maxCombo}
          user={user}
          runToken={runToken}
          recording={gameOverStats.recording}
          onRetry={beginRun}
          onGoToMenu={handleReturnToMenu}
          onScoreSubmitted={handleScoreSubmitted}
        />
      )}
    </div>
  );
}
