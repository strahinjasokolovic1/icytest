import React, { useEffect, useState } from 'react';
import { LeaderboardEntry, User } from '../types';
import { fetchLeaderboard } from '../lib/gameClient';
import { SkinAvatar } from './SkinAvatar';
import { Trophy, Search, RefreshCw, UserCheck, Medal, Award } from 'lucide-react';

interface LeaderboardProps {
  currentUser: User | null;
  onRefresh?: () => void;
}

export const Leaderboard: React.FC<LeaderboardProps> = ({ currentUser, onRefresh }) => {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [totalPlayers, setTotalPlayers] = useState(0);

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

  const filteredEntries = entries.filter((e) =>
    e.username.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="s2s-plate s2s-plate--torn s2s-plate--lg w-full h-full flex flex-col [--plate-bg:var(--color-s2s-paper)]">
      <div className="s2s-plate-in p-5 sm:p-6 flex flex-col h-full text-s2s-ink">
        {/* Leaderboard Title Header */}
        <div className="flex items-center justify-between mb-4 pb-3 border-b-[3px] border-s2s-blue">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-s2s-yellow border-[3px] border-s2s-ink text-s2s-ink -rotate-3">
              <Trophy className="w-5 h-5" strokeWidth={3} />
            </div>
            <div>
              <h3 className="text-xl font-display font-black uppercase tracking-wide text-s2s-blue leading-none">
                RANG LISTA
              </h3>
              <p className="text-[11px] text-s2s-blue-dark font-body font-bold uppercase mt-1">{totalPlayers} penjača</p>
            </div>
          </div>

          <button
            onClick={() => {
              loadLeaderboard();
              if (onRefresh) onRefresh();
            }}
            disabled={loading}
            className="p-2.5 bg-white text-s2s-ink border-[3px] border-s2s-ink shadow-[3px_3px_0_var(--color-s2s-blue-dark)] hover:bg-s2s-yellow transition-colors active:translate-x-[2px] active:translate-y-[2px] active:shadow-none s2s-focus"
            title="Osveži"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={3} />
          </button>
        </div>

        {/* Search Input */}
        <div className="relative mb-4">
          <Search className="w-4 h-4 text-s2s-blue absolute left-3.5 top-3" strokeWidth={3} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pretraži..."
            className="w-full bg-white border-[3px] border-s2s-ink focus:bg-s2s-yellow/20 focus:border-s2s-blue pl-10 pr-4 py-2 text-sm text-s2s-ink placeholder:text-black/40 focus:outline-none transition-colors font-body font-bold"
          />
        </div>

        {/* Leaderboard List */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar max-h-[460px]">
          {loading ? (
            <div className="text-center py-12 text-s2s-blue-dark text-xs font-display font-black uppercase">Učitavanje...</div>
          ) : filteredEntries.length === 0 ? (
            <div className="text-center py-12 text-s2s-blue-dark text-xs font-display font-black uppercase">Nema rezultata.</div>
          ) : (
            filteredEntries.map((entry, idx) => {
              const isCurrentUser = currentUser?.id === entry.id;
              const stripe = idx % 2 === 0 ? 'bg-white' : 'bg-s2s-blue/[0.07]';

              return (
                <div
                  key={entry.id}
                  className={`p-2.5 border-b-2 border-s2s-blue-dark/30 flex items-center justify-between ${
                    isCurrentUser
                      ? 'bg-s2s-yellow border-[3px] border-s2s-ink -rotate-1 shadow-[3px_3px_0_var(--color-s2s-blue-dark)]'
                      : stripe
                  }`}
                >
                  {/* Left: Rank + Avatar + Name */}
                  <div className="flex items-center space-x-3 min-w-0">
                    <div
                      className={`w-8 h-8 flex items-center justify-center font-display font-black text-xs shrink-0 border-2 border-s2s-ink ${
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
                        <Trophy className="w-4 h-4" strokeWidth={3} />
                      ) : entry.rank === 2 ? (
                        <Medal className="w-4 h-4" strokeWidth={3} />
                      ) : entry.rank === 3 ? (
                        <Award className="w-4 h-4" strokeWidth={3} />
                      ) : (
                        <span>{entry.rank}</span>
                      )}
                    </div>

                    <div className="w-11 h-11 bg-s2s-blue border-2 border-s2s-ink flex items-center justify-center shrink-0 p-0.5">
                      <SkinAvatar avatarId={entry.avatar} size={38} />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center space-x-1.5">
                        <span className="font-display font-black uppercase text-sm text-s2s-ink truncate max-w-[110px] sm:max-w-[140px]">
                          {entry.username}
                        </span>
                        {isCurrentUser && (
                          <span className="inline-flex items-center px-1.5 py-0.5 text-[9px] font-display font-black bg-s2s-blue text-white rotate-3">
                            <UserCheck className="w-2.5 h-2.5 mr-0.5" strokeWidth={3} /> TI
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-body font-bold text-s2s-blue-dark">
                        <span>L{entry.maxFloor}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Score */}
                  <div className="text-right pl-2">
                    <div className="font-display font-black text-base text-s2s-blue tracking-tight">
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
