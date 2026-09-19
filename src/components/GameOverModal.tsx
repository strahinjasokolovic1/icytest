import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { sound } from '../lib/audio';
import { ScoreResponse, User } from '../types';
import { submitScore as submitScoreToServer } from '../lib/gameClient';
import { SkinAvatar } from './SkinAvatar';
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

    const sendRun = async () => {
      if (!user) {
        setLoading(false);
        return;
      }

      try {
        const data = await submitScoreToServer(user.userCode, score, maxFloor, maxCombo);

        if (isMounted && data.success) {
          setSubmissionResult(data);
          onScoreSubmitted(data.user);

          if (data.isNewHighScore) {
            sound.playHighScore();
            confetti({
              particleCount: 60,
              spread: 75,
              origin: { y: 0.6 },
              colors: ['#FFD720', '#2062D4', '#134595', '#FFFFFF', '#000000'],
              shapes: ['square'],
            });
          }
        }
      } catch (err) {
        console.error('Error submitting score:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    sendRun();

    return () => {
      isMounted = false;
    };
  }, [score, maxFloor, maxCombo, user, onScoreSubmitted]);

  const isNewRecord = submissionResult?.isNewHighScore;

  return (
    <div className="fixed inset-0 bg-s2s-ink/75 flex p-4 z-50 animate-fade-in text-white overflow-y-auto">
      <div className="s2s-plate s2s-plate--torn s2s-plate--lg w-full max-w-sm text-center m-auto">
        <div className="s2s-plate-in p-6 text-s2s-ink relative">
          {/* Top Avatar + title */}
          <div className="mb-4">
            <div className="inline-flex items-center justify-center mb-3 bg-s2s-blue border-[3px] border-s2s-ink p-2 -rotate-2">
              <SkinAvatar avatarId={user?.avatar} size={76} showGlow />
            </div>

            <h2
              className={`text-3xl font-display font-black uppercase tracking-tight flex items-center justify-center gap-2 -rotate-3 ${
                isNewRecord
                  ? 'text-s2s-yellow [-webkit-text-stroke:3px_#000] [paint-order:stroke_fill]'
                  : 'text-s2s-blue'
              }`}
            >
              {isNewRecord ? (
                <>
                  <Trophy className="w-6 h-6" strokeWidth={3} />
                  <span>NOVI REKORD!</span>
                </>
              ) : (
                <span>KRAJ IGRE</span>
              )}
            </h2>
          </div>

          {/* Score Breakdown */}
          <div className="mb-5 space-y-3">
            <div className="s2s-plate s2s-tilt-b">
              <div className="s2s-plate-in py-2 [--plate-bg:var(--color-s2s-blue)] [--plate-fg:var(--color-s2s-white)]">
                <span className="text-[10px] uppercase font-display font-black tracking-wider block text-s2s-yellow">
                  REZULTAT
                </span>
                <span className="text-4xl font-display font-black tracking-tight block leading-none mt-0.5">
                  {score.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="s2s-plate s2s-plate--y s2s-tilt-a">
                <div className="s2s-plate-in p-2.5">
                  <span className="text-[10px] text-s2s-blue font-display font-black uppercase flex items-center justify-center gap-1">
                    <Layers className="w-3 h-3" strokeWidth={3} /> SPRAT
                  </span>
                  <span className="text-lg font-display font-black mt-0.5 block">L{maxFloor}</span>
                </div>
              </div>

              <div className="s2s-plate s2s-plate--y s2s-tilt-b">
                <div className="s2s-plate-in p-2.5">
                  <span className="text-[10px] text-s2s-blue font-display font-black uppercase flex items-center justify-center gap-1">
                    <Flame className="w-3 h-3" strokeWidth={3} /> COMBO
                  </span>
                  <span className="text-lg font-display font-black mt-0.5 block">x{maxCombo}</span>
                </div>
              </div>
            </div>

            {submissionResult && (
              <div className="bg-s2s-yellow border-[3px] border-s2s-ink px-3 py-2 flex items-center justify-between text-xs">
                <span className="font-body font-bold uppercase">Rang</span>
                <span className="font-display font-black uppercase flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5" strokeWidth={3} />
                  <span>#{submissionResult.rank} mesto</span>
                </span>
              </div>
            )}
          </div>

          {/* Action Buttons: Menu & Repeat */}
          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={onGoToMenu}
              className="s2s-plate s2s-plate--k s2s-press s2s-focus w-full"
            >
              <span className="s2s-plate-in py-3 text-sm font-display font-black uppercase tracking-wider flex items-center justify-center space-x-2 hover:[--plate-bg:var(--color-s2s-blue)] hover:[--plate-fg:var(--color-s2s-white)]">
                <Home className="w-4 h-4" strokeWidth={3} />
                <span>MENI</span>
              </span>
            </button>

            <button
              onClick={onRetry}
              disabled={loading}
              className="s2s-plate s2s-plate--cta s2s-plate--k s2s-press s2s-focus w-full disabled:opacity-50"
            >
              <span className="s2s-plate-in py-3 pr-3 text-sm font-display font-black uppercase tracking-wider flex items-center justify-center space-x-2 [--plate-bg:var(--color-s2s-yellow)] hover:[--plate-bg:var(--color-s2s-blue)] hover:[--plate-fg:var(--color-s2s-white)]">
                <RotateCcw className="w-4 h-4" strokeWidth={3} />
                <span>PONOVO</span>
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
