import React, { useEffect, useState, useCallback, useRef } from 'react';
import { AuthModal } from './components/AuthModal';
import { IcyTowerCanvas } from './components/IcyTowerCanvas';
import { Leaderboard } from './components/Leaderboard';
import { UserProfileCard } from './components/UserProfileCard';
import { ControlsGuide } from './components/ControlsGuide';
import { GameOverModal } from './components/GameOverModal';
import { GuaranaAvatar } from './components/GuaranaAvatar';
import { User } from './types';
import { fetchLeaderboard, fetchUserByCode, startGameRun } from './lib/gameClient';
import { hasSupabaseConfig } from './lib/supabaseClient';
import { Zap, Play, Trophy, Layers, Flame, Sparkles } from 'lucide-react';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [userRank, setUserRank] = useState<number | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);

  // Global top score stats for in-game target marker
  const [globalTopScore, setGlobalTopScore] = useState(0);
  const [globalTopUser, setGlobalTopUser] = useState('');

  // Game session & screen flow state
  const [isGameActive, setIsGameActive] = useState(false);
  const [gameSessionKey, setGameSessionKey] = useState(0);
  const [startingClimb, setStartingClimb] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const runTokenRef = useRef<string | null>(null);

  // Game over state
  const [gameOverStats, setGameOverStats] = useState<{
    score: number;
    maxFloor: number;
    maxCombo: number;
    runToken: string | null;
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
      const data = await fetchLeaderboard();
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
    if (!hasSupabaseConfig()) {
      setLoadingUser(false);
      return;
    }

    const savedCode = localStorage.getItem('icy_tower_user_code');
    // Ignore leftover codes from the old local/Firebase demo (GUA-...).
    if (savedCode && !savedCode.toUpperCase().startsWith('GUA-')) {
      fetchUserData(savedCode);
    } else {
      localStorage.removeItem('icy_tower_user_code');
      setLoadingUser(false);
    }
    fetchGlobalTop();
  }, [fetchUserData, fetchGlobalTop]);

  const handleAuthSuccess = (newUser: User) => {
    setUser(newUser);
    fetchUserData(newUser.userCode);
    fetchGlobalTop();
  };

  const handleLogout = () => {
    localStorage.removeItem('icy_tower_user_code');
    runTokenRef.current = null;
    setUser(null);
    setUserRank(null);
  };

  const beginClimb = useCallback(async () => {
    if (!user || startingClimb) return;
    setStartingClimb(true);
    setStartError(null);
    try {
      const { runToken } = await startGameRun(user.userCode);
      runTokenRef.current = runToken;
      setGameOverStats(null);
      setGameSessionKey((k) => k + 1);
      setIsGameActive(true);
    } catch (err) {
      runTokenRef.current = null;
      setStartError(err instanceof Error ? err.message : 'Greška pri startu partije.');
    } finally {
      setStartingClimb(false);
    }
  }, [user, startingClimb]);

  const handleStartClimb = () => {
    void beginClimb();
  };

  const handleGameOver = (score: number, maxFloor: number, maxCombo: number) => {
    const runToken = runTokenRef.current;
    runTokenRef.current = null;
    setGameOverStats({ score, maxFloor, maxCombo, runToken });
  };

  const handleRetryClimb = () => {
    void beginClimb();
  };

  // Return to main menu
  const handleReturnToMenu = () => {
    runTokenRef.current = null;
    setGameOverStats(null);
    setIsGameActive(false);
    fetchGlobalTop();
    if (user) {
      fetchUserData(user.userCode);
    }
  };

  const handleScoreSubmitted = (updatedUser: User) => {
    setUser(updatedUser);
    fetchGlobalTop();
  };

  if (!hasSupabaseConfig()) {
    return (
      <div className="min-h-screen bg-[#070709] flex items-center justify-center p-6 text-center text-white">
        <div className="max-w-md space-y-3">
          <p className="text-lime-400 font-black uppercase tracking-wider">Nedostaje konfiguracija</p>
          <p className="text-sm text-zinc-400">
            Konfiguracija za ovaj deploy nije učitana. Proveri environment variables na hostingu i uradi novi deploy.
          </p>
        </div>
      </div>
    );
  }

  if (loadingUser) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center text-lime-400 font-mono text-sm">
        <div className="flex flex-col items-center space-y-3">
          <div className="w-10 h-10 border-4 border-lime-500 border-t-transparent rounded-full animate-spin" />
          <span className="font-bold tracking-wider">Učitavanje...</span>
        </div>
      </div>
    );
  }

  // If user is not logged in, show dedicated standalone Authentication Screen
  if (!user) {
    return <AuthModal onSuccess={handleAuthSuccess} />;
  }

  return (
    <div
      className={`min-h-screen bg-[#070709] text-white font-sans antialiased selection:bg-lime-500 selection:text-black ${
        isGameActive ? 'flex flex-col justify-center items-center p-2 sm:p-4' : 'pb-10'
      }`}
    >
      {/* Header (Hidden while in dedicated game mode) */}
      {!isGameActive && (
        <header className="border-b-2 border-lime-500/40 bg-zinc-950/95 backdrop-blur-md sticky top-0 z-30 shadow-[0_4px_25px_rgba(0,0,0,0.8)]">
          <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-9 h-9 rounded-2xl bg-zinc-900 border-2 border-lime-400/80 flex items-center justify-center p-0.5 shadow-[0_0_15px_rgba(34,197,94,0.3)]">
                <GuaranaAvatar avatarId="guarana-original" size={28} />
              </div>
              <div className="flex items-baseline space-x-2">
                <span className="text-xl sm:text-2xl font-black italic tracking-tighter text-white">
                  GUARANA <span className="text-lime-400">NO SLEEP</span> CLIMB
                </span>
              </div>
            </div>

            <div className="flex items-center space-x-3">
              <div className="text-right hidden sm:block">
                <div className="text-[9px] uppercase text-zinc-400 font-black">KOD</div>
                <div className="text-xs font-mono font-black text-lime-400">{user.userCode}</div>
              </div>
              <div className="w-9 h-9 rounded-2xl bg-zinc-900 border-2 border-lime-400 p-0.5 flex items-center justify-center shadow-md">
                <GuaranaAvatar avatarId={user.avatar} size={28} />
              </div>
            </div>
          </div>
        </header>
      )}

      {/* Main Container */}
      <main
        className={`w-full ${
          isGameActive ? 'max-w-lg mx-auto' : 'max-w-7xl mx-auto px-4 pt-6 space-y-5'
        }`}
      >
        {/* Logged in User Profile Banner (Hidden while playing) */}
        {!isGameActive && (
          <UserProfileCard
            user={user}
            rank={userRank}
            onLogout={handleLogout}
            onUserUpdated={(updatedUser) => {
              setUser(updatedUser);
              fetchGlobalTop();
            }}
          />
        )}

        {/* Game Active Mode: Dedicated Game Screen */}
        {isGameActive ? (
          <div className="w-full flex flex-col items-center animate-fade-in">
            <IcyTowerCanvas
              key={gameSessionKey}
              user={user}
              globalTopScore={globalTopScore}
              globalTopUser={globalTopUser}
              autoStart={true}
              onGameOver={handleGameOver}
              onExitToMenu={handleReturnToMenu}
              onRestartRequest={handleRetryClimb}
            />
            {startError && (
              <p className="text-xs text-red-400 font-semibold mt-3 px-4 text-center">{startError}</p>
            )}
          </div>
        ) : (
          /* Main Menu Layout: Start Game Hero Card (Left) + Leaderboard (Right) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left Column: Start Game Hero Launcher */}
            <div className="lg:col-span-7 flex flex-col">
              <div className="bg-zinc-950/90 border-2 border-lime-500/40 rounded-3xl p-6 sm:p-8 shadow-[0_0_40px_rgba(34,197,94,0.15)] backdrop-blur-md flex flex-col items-center justify-between text-center relative overflow-hidden h-full min-h-[480px]">
                {/* Background ambient lighting */}
                <div className="absolute -top-16 left-1/2 -translate-x-1/2 w-64 h-64 bg-lime-500/15 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute -bottom-16 right-0 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

                {/* Character preview */}
                <div className="relative pt-2">
                  <div className="relative cursor-pointer transition-transform hover:scale-105 active:scale-95">
                    <GuaranaAvatar avatarId={user?.avatar || 'guarana-original'} size={96} showGlow />
                  </div>
                  <div className="mt-3">
                    <span className="text-[11px] font-black uppercase tracking-widest text-lime-400 bg-lime-500/10 border border-lime-500/30 px-3 py-1 rounded-full inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> NO SLEEP CLIMBER
                    </span>
                  </div>
                </div>

                {/* Title and user stats */}
                <div className="my-6 space-y-3 w-full max-w-sm">
                  <h2 className="text-2xl sm:text-3xl font-black italic tracking-tight text-white">
                    SPREMAN ZA <span className="text-lime-400">NO SLEEP</span> SKOK?
                  </h2>

                  {user && (
                    <div className="bg-black/70 border border-zinc-800 rounded-2xl p-3.5 grid grid-cols-2 gap-2 shadow-inner">
                      <div className="text-left pl-2">
                        <span className="text-[10px] text-zinc-500 uppercase font-black flex items-center gap-1">
                          <Trophy className="w-3 h-3 text-lime-400" /> REKORD
                        </span>
                        <span className="text-lg font-black text-lime-400 font-mono">
                          {user.highScore.toLocaleString()}
                        </span>
                      </div>
                      <div className="text-right pr-2">
                        <span className="text-[10px] text-zinc-500 uppercase font-black flex items-center justify-end gap-1">
                          <Layers className="w-3 h-3 text-yellow-400" /> NAJVIŠI SPRAT
                        </span>
                        <span className="text-lg font-black text-yellow-400 font-mono">
                          L{user.maxFloor}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Big Instant Play Action Button */}
                <div className="w-full max-w-sm space-y-3 pb-2">
                  <button
                    onClick={handleStartClimb}
                    disabled={startingClimb}
                    className="w-full bg-gradient-to-r from-lime-500 via-emerald-400 to-lime-400 hover:from-lime-400 hover:to-emerald-300 text-black font-black py-4 px-8 rounded-2xl shadow-[0_0_35px_rgba(34,197,94,0.45)] transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center space-x-3 text-lg uppercase tracking-wider group disabled:opacity-60"
                  >
                    <Play className="w-6 h-6 fill-current transition-transform group-hover:scale-110" />
                    <span>{startingClimb ? 'PRIPREMA...' : 'ZAPOČNI IGRU'}</span>
                  </button>
                  {startError && (
                    <p className="text-xs text-red-400 font-semibold">{startError}</p>
                  )}

                  <div className="text-[11px] text-zinc-400 font-medium flex items-center justify-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400" />
                    <span>Nitro tile resetuje nivo tečnosti na dno!</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Leaderboard */}
            <div className="lg:col-span-5 flex flex-col h-full">
              <Leaderboard currentUser={user} onRefresh={fetchGlobalTop} />
            </div>
          </div>
        )}

        {/* Platform Types & Controls Guide (Hidden while playing) */}
        {!isGameActive && <ControlsGuide />}
      </main>

      {/* Game Over Modal (With Menu and Repeat buttons) */}
      {gameOverStats && (
        <GameOverModal
          score={gameOverStats.score}
          maxFloor={gameOverStats.maxFloor}
          maxCombo={gameOverStats.maxCombo}
          runToken={gameOverStats.runToken}
          user={user}
          onRetry={handleRetryClimb}
          onGoToMenu={handleReturnToMenu}
          onScoreSubmitted={handleScoreSubmitted}
          startError={startError}
        />
      )}
    </div>
  );
}
