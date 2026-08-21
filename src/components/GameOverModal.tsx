import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { sound } from '../lib/audio';
import { ScoreResponse, User } from '../types';
import { GuaranaAvatar } from './GuaranaAvatar';
import { Trophy, RotateCcw, Flame, Layers, Home } from 'lucide-react';

interface GameOverModalProps {
  score: number;
  maxFloor: number;
  maxCombo: number;
  user: User | null;
  onRetry: () => void;
  onGoToMenu: () => void;
  onScoreSubmitted: (updatedUser: User) => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  score,
  maxFloor,
  maxCombo,
  user,
  onRetry,
  onGoToMenu,
  onScoreSubmitted,
}) => {
  const [submissionResult, setSubmissionResult] = useState<ScoreResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const submitScore = async () => {
      if (!user) {
        setLoading(false);
        return;
      }

      try {
        const res = await fetch('/api/scores', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userCode: user.userCode,
            score,
            maxFloor,
            maxCombo,
          }),
        });

        const data: ScoreResponse = await res.json();

        if (isMounted && res.ok && data.success) {
          setSubmissionResult(data);
          onScoreSubmitted(data.user);

          if (data.isNewHighScore) {
            sound.playHighScore();
            confetti({
              particleCount: 100,
              spread: 70,
              origin: { y: 0.6 },
            });
          }
        }
      } catch (err) {
        console.error('Error submitting score:', err);
        if (isMounted && user) {
          const isNewHighScore = score > user.highScore;
          const updatedUser: User = {
            ...user,
            highScore: Math.max(user.highScore, Math.round(score)),
            maxFloor: Math.max(user.maxFloor, maxFloor),
            maxCombo: Math.max(user.maxCombo, maxCombo),
            gamesPlayed: (user.gamesPlayed || 0) + 1,
            totalFloorsClimbed: (user.totalFloorsClimbed || 0) + maxFloor,
          };
          setSubmissionResult({
            success: true,
            isNewHighScore,
            user: updatedUser,
            rank: 1,
          });
          onScoreSubmitted(updatedUser);
          if (isNewHighScore) {
            sound.playHighScore();
            confetti({
              particleCount: 100,
              spread: 70,
              origin: { y: 0.6 },
            });
          }
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    submitScore();

    return () => {
      isMounted = false;
    };
  }, [score, maxFloor, maxCombo, user, onScoreSubmitted]);

  const isNewRecord = submissionResult?.isNewHighScore;

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fade-in text-white">
      <div className="bg-zinc-950 border-2 border-lime-500/50 rounded-3xl w-full max-w-sm p-6 shadow-[0_0_50px_rgba(34,197,94,0.3)] text-center relative overflow-hidden">
        {/* Glow */}
        <div
          className={`absolute -top-12 left-1/2 -translate-x-1/2 w-48 h-48 rounded-full blur-3xl pointer-events-none ${
            isNewRecord ? 'bg-yellow-500/25' : 'bg-lime-500/20'
          }`}
        />

        {/* Top Avatar */}
        <div className="mb-4">
          <div className="inline-flex items-center justify-center mb-3">
            <GuaranaAvatar avatarId={user?.avatar} size={76} showGlow />
          </div>

          <h2 className="text-2xl font-black italic text-white tracking-tight flex items-center justify-center gap-2">
            {isNewRecord ? (
              <>
                <Trophy className="w-6 h-6 text-yellow-400 fill-yellow-400" />
                <span>NOVI REKORD!</span>
              </>
            ) : (
              <span>KRAJ IGRE</span>
            )}
          </h2>
        </div>

        {/* Score Breakdown Card */}
        <div className="bg-black/80 border border-zinc-800 rounded-2xl p-4 mb-5 space-y-3 shadow-inner">
          <div>
            <span className="text-[10px] text-zinc-500 uppercase font-black tracking-wider block">
              REZULTAT
            </span>
            <span className="text-3xl font-black text-lime-400 font-mono tracking-tight block mt-0.5">
              {score.toLocaleString()}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-800">
            <div className="bg-zinc-900/90 border border-zinc-800 p-2.5 rounded-xl">
              <span className="text-[10px] text-yellow-400 font-black block flex items-center justify-center gap-1">
                <Layers className="w-3 h-3" /> SPRAT
              </span>
              <span className="text-base font-black text-white font-mono mt-0.5 block">
                L{maxFloor}
              </span>
            </div>

            <div className="bg-zinc-900/90 border border-zinc-800 p-2.5 rounded-xl">
              <span className="text-[10px] text-lime-400 font-black block flex items-center justify-center gap-1">
                <Flame className="w-3 h-3" /> COMBO
              </span>
              <span className="text-base font-black text-white font-mono mt-0.5 block">
                x{maxCombo}
              </span>
            </div>
          </div>

          {/* Rank Position with Lucide trophy */}
          {submissionResult && (
            <div className="bg-zinc-900/90 border border-lime-500/30 p-2.5 rounded-xl flex items-center justify-between text-xs">
              <span className="text-zinc-400 font-semibold">Rang:</span>
              <span className="font-black text-yellow-400 font-mono flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5 fill-yellow-400" />
                <span>#{submissionResult.rank} mesto</span>
              </span>
            </div>
          )}
        </div>

        {/* Action Buttons: Repeat & Menu */}
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={onGoToMenu}
            className="w-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 hover:border-zinc-500 text-zinc-300 hover:text-white font-black py-3.5 rounded-2xl transition-all text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center space-x-2 active:scale-95 shadow-md"
          >
            <Home className="w-4 h-4 text-zinc-400" />
            <span>MENI</span>
          </button>

          <button
            onClick={onRetry}
            disabled={loading}
            className="w-full bg-gradient-to-r from-lime-500 via-emerald-400 to-lime-400 hover:from-lime-400 hover:to-emerald-300 text-black font-black py-3.5 rounded-2xl shadow-[0_0_25px_rgba(34,197,94,0.4)] transition-all text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center space-x-2 active:scale-95 disabled:opacity-50"
          >
            <RotateCcw className="w-4 h-4 text-black" />
            <span>PONOVO</span>
          </button>
        </div>
      </div>
    </div>
  );
};
