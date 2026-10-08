import React, { useCallback, useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { sound } from '../lib/audio';
import { ScoreResponse, User } from '../types';
import { GameApiError, submitScore as submitScoreToServer } from '../lib/gameClient';
import { queuePendingScore, removePendingScore } from '../lib/pendingScore';
import type { RunRecording } from '../game';
import { SkinAvatar } from './SkinAvatar';
import { StatPlate } from './StatPlate';
import { Trophy, RotateCcw, Flame, Layers, Home } from 'lucide-react';

interface GameOverModalProps {
  score: number;
  maxFloor: number;
  maxCombo: number;
  user: User | null;
  /** Per-run token from startGameRun(), required to submit this run's score. */
  runToken: string;
  /** The run's input log; the server replays it to compute the official score. */
  recording: RunRecording;
  onRetry: () => void;
  onGoToMenu: () => void;
  onScoreSubmitted: (updatedUser: User) => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  score,
  maxFloor,
  maxCombo,
  user,
  runToken,
  recording,
  onRetry,
  onGoToMenu,
  onScoreSubmitted,
}) => {
  const [submissionResult, setSubmissionResult] = useState<ScoreResponse | null>(null);
  const [loading, setLoading] = useState(true);
  // Shown when the server definitively refused the run (4xx), e.g. the replay
  // did not match, or the page is an outdated build.
  const [rejection, setRejection] = useState<string | null>(null);

  // The modal is mounted once per finished run, so the run is sent once no matter how
  // often the parent re-renders (or how the effect is re-invoked in StrictMode).
  const startedRef = useRef(false);
  const mountedRef = useRef(true);
  const pendingIdRef = useRef<string | null>(null);
  const onScoreSubmittedRef = useRef(onScoreSubmitted);
  onScoreSubmittedRef.current = onScoreSubmitted;

  const sendRun = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const data = await submitScoreToServer(user.userCode, runToken, recording, { score, maxFloor, maxCombo });
      if (!data.success) throw new Error('Server nije potvrdio rezultat.');

      if (pendingIdRef.current) {
        removePendingScore(pendingIdRef.current);
        pendingIdRef.current = null;
      }
      // Runs even if the player already left the modal, so the profile still updates.
      onScoreSubmittedRef.current(data.user);

      if (!mountedRef.current) return;
      setSubmissionResult(data);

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
    } catch (err) {
      console.error('Error submitting score:', err);
      const retryable = err instanceof GameApiError && err.retryable;
      if (!retryable && mountedRef.current) {
        setRejection(err instanceof Error && err.message ? err.message : 'Rezultat nije prihvaćen.');
      }
      if (retryable && !pendingIdRef.current) {
        // Keep the run on this device; it is resent on the next app start.
        pendingIdRef.current = queuePendingScore({
          userCode: user.userCode,
          runToken,
          recording,
          claimed: { score, maxFloor, maxCombo },
        });
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [user, runToken, recording, score, maxFloor, maxCombo]);

  useEffect(() => {
    mountedRef.current = true;
    if (!startedRef.current) {
      startedRef.current = true;
      void sendRun();
    }
    return () => {
      mountedRef.current = false;
    };
  }, [sendRun]);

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
            <StatPlate
              label="REZULTAT"
              value={score.toLocaleString()}
              plateClassName="s2s-tilt-b"
              innerClassName="py-2 [--plate-bg:var(--color-s2s-blue)] [--plate-fg:#ffffff]"
              labelClassName="text-[10px] text-s2s-yellow"
              valueClassName="text-4xl tracking-tight"
            />

            <div className="grid grid-cols-2 gap-3">
              <StatPlate
                label="SPRAT"
                value={maxFloor}
                icon={<Layers className="w-3 h-3" strokeWidth={3} />}
                plateClassName="s2s-plate--y s2s-tilt-a"
              />

              <StatPlate
                label="COMBO"
                value={`x${maxCombo}`}
                icon={<Flame className="w-3 h-3" strokeWidth={3} />}
                plateClassName="s2s-plate--y s2s-tilt-b"
              />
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

            {rejection && (
              <div
                role="alert"
                className="bg-s2s-error text-white border-[3px] border-s2s-ink px-3 py-2 text-xs font-body font-bold text-center"
              >
                Rezultat nije upisan: {rejection}
              </div>
            )}
          </div>

          {/* Action Buttons: Menu & Repeat */}
          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={onGoToMenu}
              className="s2s-plate s2s-plate--k s2s-press s2s-focus w-full"
            >
              <span className="s2s-plate-in py-3 text-sm font-display font-black uppercase tracking-wider flex items-center justify-center space-x-2 hover:[--plate-bg:var(--color-s2s-blue)] hover:[--plate-fg:#ffffff]">
                <Home className="w-4 h-4" strokeWidth={3} />
                <span>MENI</span>
              </span>
            </button>

            <button
              onClick={onRetry}
              disabled={loading}
              className="s2s-plate s2s-plate--cta s2s-plate--k s2s-press s2s-focus w-full disabled:opacity-50"
            >
              <span className="s2s-plate-in py-3 pr-3 text-sm font-display font-black uppercase tracking-wider flex items-center justify-center space-x-2 [--plate-bg:var(--color-s2s-yellow)] hover:[--plate-bg:var(--color-s2s-blue)] hover:[--plate-fg:#ffffff]">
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
