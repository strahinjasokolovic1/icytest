import React, { useEffect, useState, useCallback } from 'react';
import { AuthModal } from './components/AuthModal';
import { IcyTowerCanvas } from './components/IcyTowerCanvas';
import { Leaderboard } from './components/Leaderboard';
import { UserProfileCard } from './components/UserProfileCard';
import { GameOverModal } from './components/GameOverModal';
import { User } from './types';
import { fetchLeaderboard, fetchUserByCode } from './lib/gameClient';
import { hasSupabaseConfig } from './lib/supabaseClient';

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

  // Game over state
  const [gameOverStats, setGameOverStats] = useState<{
    score: number;
    maxFloor: number;
    maxCombo: number;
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
    if (isLocalDevPlay()) {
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
    setUser(null);
    setUserRank(null);
  };

  // Start a fresh climb from main menu
  const handleStartClimb = () => {
    setGameOverStats(null);
    setGameSessionKey((k) => k + 1);
    setIsGameActive(true);
  };

  // Game ended
  const handleGameOver = (score: number, maxFloor: number, maxCombo: number) => {
    setGameOverStats({ score, maxFloor, maxCombo });
  };

  // Retry from game over modal
  const handleRetryClimb = () => {
    setGameOverStats(null);
    setGameSessionKey((k) => k + 1);
    setIsGameActive(true);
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

  const handleScoreSubmitted = (updatedUser: User) => {
    setUser(updatedUser);
    fetchGlobalTop();
  };

  if (!hasSupabaseConfig()) {
    return (
      <div className="min-h-screen bg-s2s-blue flex items-center justify-center p-6 text-center text-white font-body">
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
    return (
      <div className="min-h-screen bg-s2s-blue flex items-center justify-center text-white font-display text-sm">
        <div className="flex flex-col items-center space-y-3">
          <img src={`${import.meta.env.BASE_URL}decor/lightning-02.svg`} alt="" className="w-14 h-auto animate-pulse" />
          <span className="font-black uppercase tracking-wider">Učitavanje...</span>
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
      className={`min-h-screen bg-s2s-blue text-white font-body antialiased selection:bg-s2s-yellow selection:text-black ${
        isGameActive ? 'flex flex-col overflow-hidden h-dvh p-0' : 'pb-10'
      }`}
    >
      {/* Header (Hidden while in dedicated game mode) */}
      {!isGameActive && (
        <header className="bg-s2s-blue sticky top-0 z-30">
          <div className="border-b-[3px] border-s2s-ink">
            <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
              <img src={`${import.meta.env.BASE_URL}branding/fonis.svg`} alt="FONIS" className="h-8 sm:h-10 w-auto object-contain" />
              <img src={`${import.meta.env.BASE_URL}branding/s2s.svg`} alt="S2S" className="h-10 sm:h-12 w-auto object-contain" />
            </div>
          </div>
          <div className="s2s-zigzag-bottom" aria-hidden />
        </header>
      )}

      {/* Main Container */}
      <main
        className={`w-full ${
          isGameActive
            ? 'flex-1 min-h-0 flex flex-col max-w-none'
            : 'max-w-7xl mx-auto px-4 pt-6 space-y-5'
        }`}
      >
        {/* Game Active Mode: Dedicated Game Screen */}
        {isGameActive ? (
          <div className="w-full flex-1 min-h-0 flex flex-col items-stretch animate-fade-in">
            <IcyTowerCanvas
              key={gameSessionKey}
              user={user}
              globalTopScore={globalTopScore}
              globalTopUser={globalTopUser}
              autoStart={true}
              onGameOver={handleGameOver}
              onExitToMenu={handleReturnToMenu}
            />
          </div>
        ) : (
          /* Main Menu Layout: Start Game Hero Card (Left) + Leaderboard (Right) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left Column: Start Game Hero Launcher */}
            <div className="lg:col-span-7 flex flex-col">
              <UserProfileCard
                user={user}
                rank={userRank}
                onLogout={handleLogout}
                onPlay={handleStartClimb}
                onUserUpdated={(updatedUser) => {
                  setUser(updatedUser);
                  fetchGlobalTop();
                }}
              />
            </div>

            {/* Right Column: Leaderboard */}
            <div className="lg:col-span-5 flex flex-col h-full">
              <Leaderboard currentUser={user} onRefresh={fetchGlobalTop} />
            </div>
          </div>
        )}

      </main>

      {/* Game Over Modal (With Menu and Repeat buttons) */}
      {gameOverStats && (
        <GameOverModal
          score={gameOverStats.score}
          maxFloor={gameOverStats.maxFloor}
          maxCombo={gameOverStats.maxCombo}
          user={user}
          onRetry={handleRetryClimb}
          onGoToMenu={handleReturnToMenu}
          onScoreSubmitted={handleScoreSubmitted}
        />
      )}
    </div>
  );
}
