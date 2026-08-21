import React, { useState } from 'react';
import { AVATAR_OPTIONS, AvatarOption, User } from '../types';
import { GuaranaAvatar } from './GuaranaAvatar';
import { KeyRound, Shield, CheckCircle2, RefreshCw, ArrowRight, UserPlus } from 'lucide-react';

interface AuthModalProps {
  onSuccess: (user: User) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onSuccess }) => {
  const [code, setCode] = useState('');
  const [isNewCode, setIsNewCode] = useState(false);
  const [username, setUsername] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState<AvatarOption>(AVATAR_OPTIONS[0]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const handleGenerateCode = async () => {
    setError(null);
    try {
      const res = await fetch('/api/auth/suggest-code');
      const data = await res.json();
      if (res.ok && data.success) {
        setCode(data.suggestedCode);
        setIsNewCode(true);
      }
    } catch {
      const random4 = Math.random().toString(36).substring(2, 6).toUpperCase();
      setCode(`GUA-${random4}`);
      setIsNewCode(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
      setError('Unesite vaš kod.');
      return;
    }

    if (isNewCode && !username.trim()) {
      setError('Unesite nadimak.');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userCode: cleanCode,
          username: username.trim() || undefined,
          avatar: selectedAvatar.id,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Greška pri proveri koda.');
      }

      if (data.requiresProfile) {
        setIsNewCode(true);
        setLoading(false);
        return;
      }

      if (data.user) {
        setSuccessNotice(`Prijavljen: ${data.user.username}`);
        localStorage.setItem('icy_tower_user_code', data.user.userCode);

        setTimeout(() => {
          onSuccess(data.user);
        }, 400);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Greška.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#070709] flex flex-col items-center justify-center p-4 selection:bg-lime-500 selection:text-black text-white relative overflow-x-hidden">
      {/* Ambient background glows */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-lime-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 left-1/2 -translate-x-1/2 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="bg-zinc-950 border-2 border-lime-500/40 rounded-3xl w-full max-w-md p-6 sm:p-7 shadow-[0_0_50px_rgba(34,197,94,0.25)] relative overflow-hidden z-10 animate-fade-in my-auto">
        {/* Background Glows */}
        <div className="absolute -top-16 -right-16 w-48 h-48 bg-lime-500/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-48 h-48 bg-yellow-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Brand Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center mb-3">
            <GuaranaAvatar avatarId={selectedAvatar.id} size={68} showGlow />
          </div>

          <h2 className="text-2xl sm:text-3xl font-black italic tracking-tighter text-white">
            GUARANA <span className="text-lime-400">NO SLEEP</span> CLIMB
          </h2>
        </div>

        {/* Error Notice */}
        {error && (
          <div className="mb-4 bg-red-500/15 border border-red-500/40 text-red-300 p-3 rounded-xl text-xs font-semibold text-center flex items-center justify-center space-x-1.5">
            <Shield className="w-4 h-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Success Notice */}
        {successNotice && (
          <div className="mb-4 bg-lime-500/20 border border-lime-500/50 text-lime-300 p-3 rounded-xl text-xs font-bold text-center flex items-center justify-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-lime-400 shrink-0" />
            <span>{successNotice}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Code Input Section */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-black uppercase tracking-wider text-lime-400 flex items-center space-x-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                <span>KOD IGRAČA</span>
              </label>

              <button
                type="button"
                onClick={handleGenerateCode}
                className="text-[11px] font-bold text-yellow-400 hover:text-yellow-300 flex items-center space-x-1 underline transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Novi kod</span>
              </button>
            </div>

            <div className="relative">
              <input
                type="text"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.toUpperCase());
                  setError(null);
                }}
                placeholder="GUA-XXXX"
                maxLength={15}
                className="w-full bg-black/80 border-2 border-zinc-800 focus:border-lime-400 rounded-2xl px-4 py-3.5 text-white font-mono text-base font-black tracking-widest placeholder:text-zinc-600 focus:outline-none transition-all shadow-inner uppercase"
                required
              />
            </div>
          </div>

          {/* If New Code detected -> Show Nickname and Avatar Selector */}
          {isNewCode && (
            <div className="space-y-4 pt-2 border-t border-zinc-800/80 animate-fade-in">
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-zinc-300 mb-1.5">
                  NADIMAK
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Unesite nadimak..."
                  maxLength={20}
                  className="w-full bg-black/80 border-2 border-zinc-800 focus:border-lime-400 rounded-2xl px-4 py-3 text-white text-sm font-bold placeholder:text-zinc-600 focus:outline-none transition-all shadow-inner"
                  required
                />
              </div>

              {/* Avatar Selector Grid (3x2 layout) */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-zinc-300 mb-2">
                  IZABERI SOVU
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {AVATAR_OPTIONS.map((avatar) => {
                    const isSelected = selectedAvatar.id === avatar.id;
                    return (
                      <button
                        key={avatar.id}
                        type="button"
                        onClick={() => setSelectedAvatar(avatar)}
                        className={`p-2.5 rounded-2xl border-2 flex flex-col items-center justify-center transition-all ${
                          isSelected
                            ? 'bg-lime-500/20 border-lime-400 shadow-[0_0_15px_rgba(34,197,94,0.4)] scale-[1.02]'
                            : 'bg-black/60 border-zinc-800 hover:border-zinc-700 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <GuaranaAvatar avatarId={avatar.id} size={44} />
                        <span className="text-[10px] font-black mt-1 text-white truncate w-full text-center">
                          {avatar.tag}
                        </span>
                        <span className="text-[8px] text-zinc-400 truncate w-full text-center">
                          {avatar.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-lime-500 via-emerald-400 to-lime-400 hover:from-lime-400 hover:to-emerald-300 text-black font-black py-4 rounded-2xl shadow-[0_0_30px_rgba(34,197,94,0.4)] transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center space-x-2 text-base uppercase tracking-wider disabled:opacity-50"
          >
            {loading ? (
              <RefreshCw className="w-5 h-5 animate-spin" />
            ) : isNewCode ? (
              <>
                <UserPlus className="w-5 h-5" />
                <span>REGISTRUJ SE</span>
              </>
            ) : (
              <>
                <ArrowRight className="w-5 h-5" />
                <span>PRIJAVI SE</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
