import React, { useEffect, useState } from 'react';
import { LeaderboardEntry, User } from '../types';
import { GuaranaAvatar } from './GuaranaAvatar';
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

  const fetchLeaderboard = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/leaderboard');
      const data = await res.json();
      if (res.ok && data.success) {
        setEntries(data.leaderboard);
        setTotalPlayers(data.totalPlayers);
      }
    } catch (err) {
      console.error('Error loading leaderboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaderboard();
  }, []);

  const filteredEntries = entries.filter(
    (e) =>
      e.username.toLowerCase().includes(search.toLowerCase()) ||
      e.userCode.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="bg-zinc-950/90 border-2 border-lime-500/30 rounded-3xl p-5 sm:p-6 shadow-[0_0_30px_rgba(34,197,94,0.1)] w-full flex flex-col h-full backdrop-blur-md text-white">
      {/* Leaderboard Title Header */}
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-zinc-800">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 rounded-2xl bg-lime-500/15 border border-lime-500/40 text-lime-400 shadow-[0_0_15px_rgba(34,197,94,0.25)]">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-lime-400">
              RANG LISTA
            </h3>
            <p className="text-[11px] text-zinc-500 font-mono">{totalPlayers} penjača</p>
          </div>
        </div>

        <button
          onClick={() => {
            fetchLeaderboard();
            if (onRefresh) onRefresh();
          }}
          disabled={loading}
          className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 transition-colors border border-zinc-700 active:scale-95"
          title="Osveži"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-lime-400' : ''}`} />
        </button>
      </div>

      {/* Search Input */}
      <div className="relative mb-4">
        <Search className="w-4 h-4 text-lime-400 absolute left-3.5 top-3" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Pretraži..."
          className="w-full bg-black/80 border border-zinc-800 focus:border-lime-400 rounded-2xl pl-10 pr-4 py-2 text-xs text-white placeholder:text-zinc-600 focus:outline-none transition-colors shadow-inner font-semibold"
        />
      </div>

      {/* Leaderboard Table / List */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar max-h-[460px]">
        {loading ? (
          <div className="text-center py-12 text-zinc-500 text-xs font-mono">Učitavanje...</div>
        ) : filteredEntries.length === 0 ? (
          <div className="text-center py-12 text-zinc-500 text-xs font-mono">Nema rezultata.</div>
        ) : (
          filteredEntries.map((entry) => {
            const isCurrentUser = currentUser?.userCode === entry.userCode;
            const isTop1 = entry.rank === 1;

            return (
              <div
                key={entry.id}
                className={`p-3 rounded-2xl border transition-all flex items-center justify-between ${
                  isCurrentUser
                    ? 'bg-lime-500/15 border-2 border-lime-400 text-white shadow-[0_0_20px_rgba(34,197,94,0.2)]'
                    : isTop1
                    ? 'bg-yellow-500/10 border-2 border-yellow-500/50 shadow-md'
                    : 'bg-black/50 border-zinc-800/80 hover:border-zinc-700'
                }`}
              >
                {/* Left: Rank + Avatar + Name */}
                <div className="flex items-center space-x-3 min-w-0">
                  {/* Rank Badge with Lucide icons */}
                  <div className="w-7 h-7 rounded-xl flex items-center justify-center font-black text-xs shrink-0">
                    {entry.rank === 1 ? (
                      <div className="w-7 h-7 rounded-lg bg-yellow-500/20 border border-yellow-500/60 flex items-center justify-center text-yellow-400">
                        <Trophy className="w-4 h-4 fill-yellow-400" />
                      </div>
                    ) : entry.rank === 2 ? (
                      <div className="w-7 h-7 rounded-lg bg-slate-400/20 border border-slate-400/60 flex items-center justify-center text-slate-300">
                        <Medal className="w-4 h-4 fill-slate-300" />
                      </div>
                    ) : entry.rank === 3 ? (
                      <div className="w-7 h-7 rounded-lg bg-amber-700/20 border border-amber-600/60 flex items-center justify-center text-amber-500">
                        <Award className="w-4 h-4 fill-amber-500" />
                      </div>
                    ) : (
                      <span className="text-zinc-500 font-mono font-black text-xs">#{entry.rank}</span>
                    )}
                  </div>

                  {/* Guarana Avatar Head */}
                  <div className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-700 flex items-center justify-center shrink-0 p-0.5">
                    <GuaranaAvatar avatarId={entry.avatar} size={34} />
                  </div>

                  {/* User info */}
                  <div className="min-w-0">
                    <div className="flex items-center space-x-1.5">
                      <span className="font-black text-xs text-white truncate max-w-[110px] sm:max-w-[140px]">
                        {entry.username}
                      </span>
                      {isCurrentUser && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-black bg-lime-500 text-black shadow">
                          <UserCheck className="w-2.5 h-2.5 mr-0.5" /> TI
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-zinc-400">
                      <span>L{entry.maxFloor}</span> • <span className="text-zinc-500">{entry.userCode}</span>
                    </div>
                  </div>
                </div>

                {/* Right: Score */}
                <div className="text-right pl-2">
                  <div className="font-mono font-black text-sm text-lime-400 tracking-tight">
                    {entry.highScore.toLocaleString()}
                  </div>
                  <div className="text-[9px] text-zinc-500 font-bold uppercase">BODOVA</div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
