import React, { useEffect, useState } from 'react';
import { LeaderboardEntry, User } from '../types';
import { fetchLeaderboard } from '../lib/gameClient';
import { SkinAvatar } from './SkinAvatar';
import { Trophy, RefreshCw, UserCheck, Medal, Award } from 'lucide-react';

const TOP_COUNT = 20;

interface LeaderboardProps {
  currentUser: User | null;
  /** current user's overall rank, used when they are outside the top list */
  currentRank?: number | null;
  onRefresh?: () => void;
}

const REFRESH_COOLDOWN_MS = 5_000;

export const Leaderboard: React.FC<LeaderboardProps> = ({ currentUser, currentRank, onRefresh }) => {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [refreshCoolingDown, setRefreshCoolingDown] = useState(false);

  const loadLeaderboard = async () => {
    setLoading(true);
    try {
      const data = await fetchLeaderboard();
      setEntries(data.leaderboard);
      setTotalPlayers(data.totalPlayers);
    } catch (err) {
      console.error('Error loading leaderboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLeaderboard();
  }, []);

  const top = entries.slice(0, TOP_COUNT);
  const inTop = !!currentUser && top.some((e) => e.id === currentUser.id);
  const showOwn = !!currentUser && !loading && !inTop;

  return (
    <div className="s2s-plate s2s-plate--torn s2s-plate--lg w-full h-full min-h-0 flex flex-col [--plate-bg:var(--color-s2s-paper)]">
      <div className="s2s-plate-in p-3 flex flex-col h-full min-h-0 text-s2s-ink">
        {/* Header */}
        <div className="flex items-center justify-between mb-2 pb-2 border-b-[3px] border-s2s-blue shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-s2s-yellow border-[3px] border-s2s-ink text-s2s-ink -rotate-3">
              <Trophy className="w-4 h-4" strokeWidth={3} />
            </div>
            <div>
              <h3 className="text-lg font-display font-black uppercase tracking-wide text-s2s-blue leading-none">
                RANG LISTA
              </h3>
            </div>
          </div>

          <button
            onClick={() => {
              if (refreshCoolingDown) return;
              loadLeaderboard();
              if (onRefresh) onRefresh();
              setRefreshCoolingDown(true);
              setTimeout(() => setRefreshCoolingDown(false), REFRESH_COOLDOWN_MS);
            }}
            disabled={loading || refreshCoolingDown}
            className="p-2 bg-white text-s2s-ink border-[3px] border-s2s-ink shadow-[3px_3px_0_var(--color-s2s-blue-dark)] hover:bg-s2s-yellow transition-colors active:translate-x-[2px] active:translate-y-[2px] active:shadow-none s2s-focus disabled:opacity-50"
            title="Osveži"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={3} />
          </button>
        </div>

        {/* Own result, pinned above the list when outside the top */}
        {showOwn && currentUser && (
          <div className="shrink-0 mb-2 px-2.5 py-2 bg-s2s-yellow border-[3px] border-s2s-ink -rotate-1 shadow-[3px_3px_0_var(--color-s2s-blue-dark)] flex items-center justify-between">
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="min-w-[2.25rem] h-8 px-1.5 flex items-center justify-center bg-s2s-ink text-white font-display font-black text-xs shrink-0">
                {currentRank ? `#${currentRank}` : '—'}
              </div>
              <div className="w-9 h-9 bg-s2s-blue border-2 border-s2s-ink flex items-center justify-center shrink-0 p-0.5">
                <SkinAvatar avatarId={currentUser.avatar} size={30} />
              </div>
              <div className="min-w-0">
                <div className="font-display font-black uppercase text-sm truncate">{currentUser.username}</div>
              </div>
            </div>
            <div className="text-right pl-2 shrink-0">
              <div className="font-display font-black text-base text-s2s-blue leading-none">
                {currentUser.highScore.toLocaleString()}
              </div>
              <div className="text-[9px] text-s2s-blue-dark font-body font-bold uppercase">BODOVA</div>
            </div>
          </div>
        )}

        {/* Top list */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pl-1 pr-2 py-2 custom-scrollbar">
          {loading ? (
            <div className="text-center py-8 text-s2s-blue-dark text-xs font-display font-black uppercase">Učitavanje...</div>
          ) : top.length === 0 ? (
            <div className="text-center py-8 text-s2s-blue-dark text-xs font-display font-black uppercase">Nema rezultata.</div>
          ) : (
            top.map((entry, idx) => {
              const isCurrentUser = currentUser?.id === entry.id;
              const stripe = idx % 2 === 0 ? 'bg-white' : 'bg-s2s-blue/[0.07]';

              return (
                <div
                  key={entry.id}
                  className={`p-2 border-b-2 border-s2s-blue-dark/30 flex items-center justify-between ${
                    isCurrentUser
                      ? 'bg-s2s-yellow border-[3px] border-s2s-ink -rotate-1 shadow-[3px_3px_0_var(--color-s2s-blue-dark)]'
                      : stripe
                  }`}
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <div
                      className={`w-7 h-7 flex items-center justify-center font-display font-black text-xs shrink-0 border-2 border-s2s-ink ${
                        entry.rank === 1
                          ? 'bg-s2s-yellow text-s2s-ink -rotate-3'
                          : entry.rank === 2
                          ? 'bg-white text-s2s-ink rotate-2'
                          : entry.rank === 3
                          ? 'bg-s2s-blue text-white -rotate-2'
                          : 'bg-s2s-ink text-white'
                      }`}
                    >
                      {entry.rank === 1 ? (
                        <Trophy className="w-3.5 h-3.5" strokeWidth={3} />
                      ) : entry.rank === 2 ? (
                        <Medal className="w-3.5 h-3.5" strokeWidth={3} />
                      ) : entry.rank === 3 ? (
                        <Award className="w-3.5 h-3.5" strokeWidth={3} />
                      ) : (
                        <span>{entry.rank}</span>
                      )}
                    </div>

                    <div className="w-9 h-9 bg-s2s-blue border-2 border-s2s-ink flex items-center justify-center shrink-0 p-0.5">
                      <SkinAvatar avatarId={entry.avatar} size={30} />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center space-x-1.5">
                        <span className="font-display font-black uppercase text-sm text-s2s-ink truncate max-w-[100px] sm:max-w-[130px]">
                          {entry.username}
                        </span>
                        {isCurrentUser && (
                          <span className="inline-flex items-center px-1.5 py-0.5 text-[9px] font-display font-black bg-s2s-blue text-white rotate-3">
                            <UserCheck className="w-2.5 h-2.5 mr-0.5" strokeWidth={3} /> TI
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-body font-bold text-s2s-blue-dark">
                        <span>{entry.maxFloor}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right pl-2">
                    <div className="font-display font-black text-sm text-s2s-blue tracking-tight">
                      {entry.highScore.toLocaleString()}
                    </div>
                    <div className="text-[9px] text-s2s-blue-dark font-body font-bold uppercase">BODOVA</div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
