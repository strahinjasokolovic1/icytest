import React, { useState } from 'react';
import { AVATAR_OPTIONS, AvatarOption, User } from '../types';
import { loginWithCode, updateProfile } from '../lib/gameClient';
import { GuaranaAvatar } from './GuaranaAvatar';
import { KeyRound, Shield, CheckCircle2, RefreshCw, ArrowRight, UserRound } from 'lucide-react';

interface AuthModalProps {
  onSuccess: (user: User) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onSuccess }) => {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [verifiedCode, setVerifiedCode] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState<AvatarOption>(AVATAR_OPTIONS[0]);

  const finishLogin = (user: User) => {
    setSuccessNotice(`Prijavljen: ${user.username}`);
    localStorage.setItem('icy_tower_user_code', user.userCode);
    setTimeout(() => {
      onSuccess(user);
    }, 400);
  };

  const resetSetupIfCodeChanged = (nextCode: string) => {
    const clean = nextCode.trim().toUpperCase();
    if (verifiedCode && clean !== verifiedCode) {
      setNeedsProfile(false);
      setVerifiedCode(null);
      setUsername('');
      setSelectedAvatar(AVATAR_OPTIONS[0]);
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

    setLoading(true);

    try {
      if (needsProfile && verifiedCode === cleanCode) {
        const trimmedName = username.trim();
        if (!trimmedName) {
          setError('Unesite nadimak.');
          setLoading(false);
          return;
        }

        const saved = await updateProfile(cleanCode, trimmedName, selectedAvatar.id);
        if (!saved.user) {
          throw new Error('Greška pri čuvanju profila.');
        }
        finishLogin(saved.user);
        return;
      }

      const data = await loginWithCode(cleanCode);
      if (!data.user) {
        throw new Error('Kod nije pronađen.');
      }

      if (data.needsProfile) {
        setNeedsProfile(true);
        setVerifiedCode(data.user.userCode || cleanCode);
        return;
      }

      finishLogin(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Greška.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#070709] flex flex-col items-center justify-center p-4 selection:bg-lime-500 selection:text-black text-white relative overflow-x-hidden">
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-lime-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 left-1/2 -translate-x-1/2 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="bg-zinc-950 border-2 border-lime-500/40 rounded-3xl w-full max-w-md p-6 sm:p-7 shadow-[0_0_50px_rgba(34,197,94,0.25)] relative overflow-hidden z-10 animate-fade-in my-auto">
        <div className="absolute -top-16 -right-16 w-48 h-48 bg-lime-500/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-48 h-48 bg-yellow-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center mb-3">
            <GuaranaAvatar
              avatarId={needsProfile ? selectedAvatar.id : 'guarana-original'}
              size={68}
              showGlow
            />
          </div>

          <h2 className="text-2xl sm:text-3xl font-black italic tracking-tighter text-white">
            GUARANA <span className="text-lime-400">NO SLEEP</span> CLIMB
          </h2>
          <p className="mt-2 text-xs text-zinc-400 font-semibold">
            {needsProfile
              ? 'Prvi put na ovom kodu — izaberi nadimak i sovu.'
              : 'Unesite kod koji ste dobili. Nema registracije.'}
          </p>
        </div>

        {error && (
          <div className="mb-4 bg-red-500/15 border border-red-500/40 text-red-300 p-3 rounded-xl text-xs font-semibold text-center flex items-center justify-center space-x-1.5">
            <Shield className="w-4 h-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successNotice && (
          <div className="mb-4 bg-lime-500/20 border border-lime-500/50 text-lime-300 p-3 rounded-xl text-xs font-bold text-center flex items-center justify-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-lime-400 shrink-0" />
            <span>{successNotice}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-black uppercase tracking-wider text-lime-400 flex items-center space-x-1.5 mb-1.5">
              <KeyRound className="w-3.5 h-3.5" />
              <span>PRISTUPNI KOD</span>
            </label>

            <input
              type="text"
              value={code}
              onChange={(e) => {
                const next = e.target.value.toUpperCase();
                setCode(next);
                setError(null);
                resetSetupIfCodeChanged(next);
              }}
              placeholder="UNESITE KOD"
              maxLength={20}
              className="w-full bg-black/80 border-2 border-zinc-800 focus:border-lime-400 rounded-2xl px-4 py-3.5 text-white font-mono text-base font-black tracking-widest placeholder:text-zinc-600 focus:outline-none transition-all shadow-inner uppercase"
              required
            />
          </div>

          {needsProfile && (
            <div className="space-y-4 animate-fade-in">
              <div>
                <label className="text-xs font-black uppercase tracking-wider text-lime-400 flex items-center space-x-1.5 mb-1.5">
                  <UserRound className="w-3.5 h-3.5" />
                  <span>NADIMAK</span>
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Unesite nadimak"
                  maxLength={20}
                  className="w-full bg-black/80 border-2 border-zinc-800 focus:border-lime-400 rounded-2xl px-4 py-3.5 text-white text-sm font-bold placeholder:text-zinc-600 focus:outline-none transition-all shadow-inner"
                  autoFocus
                />
                <div className="text-[10px] text-zinc-500 text-right mt-1 font-mono">{username.length}/20</div>
              </div>

              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-lime-400 mb-2">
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
                        className={`p-2.5 rounded-2xl border-2 flex flex-col items-center transition-all ${
                          isSelected
                            ? 'bg-lime-500/20 border-lime-400 shadow-[0_0_15px_rgba(34,197,94,0.35)] scale-105'
                            : 'bg-black/60 border-zinc-800 hover:border-zinc-700 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <GuaranaAvatar avatarId={avatar.id} size={42} />
                        <span className="text-[10px] font-black mt-1 text-white truncate w-full text-center">
                          {avatar.tag}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-lime-500 via-emerald-400 to-lime-400 hover:from-lime-400 hover:to-emerald-300 text-black font-black py-4 rounded-2xl shadow-[0_0_30px_rgba(34,197,94,0.4)] transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center space-x-2 text-base uppercase tracking-wider disabled:opacity-50"
          >
            {loading ? (
              <RefreshCw className="w-5 h-5 animate-spin" />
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
