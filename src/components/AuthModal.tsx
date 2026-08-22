import React, { useState } from 'react';
import { User } from '../types';
import { GuaranaAvatar } from './GuaranaAvatar';
import { KeyRound, Shield, CheckCircle2, RefreshCw, ArrowRight } from 'lucide-react';

interface AuthModalProps {
  onSuccess: (user: User) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onSuccess }) => {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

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
      const res = await fetch('/api/auth/access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userCode: cleanCode }),
      });

      const data = await res.json();

      if (!res.ok || !data.success || !data.user) {
        throw new Error(data.error || 'Kod nije pronađen.');
      }

      setSuccessNotice(`Prijavljen: ${data.user.username}`);
      localStorage.setItem('icy_tower_user_code', data.user.userCode);

      setTimeout(() => {
        onSuccess(data.user);
      }, 400);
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
            <GuaranaAvatar avatarId="guarana-original" size={68} showGlow />
          </div>

          <h2 className="text-2xl sm:text-3xl font-black italic tracking-tighter text-white">
            GUARANA <span className="text-lime-400">NO SLEEP</span> CLIMB
          </h2>
          <p className="mt-2 text-xs text-zinc-400 font-semibold">
            Unesite kod koji ste dobili. Nema registracije.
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
                setCode(e.target.value.toUpperCase());
                setError(null);
              }}
              placeholder="UNESITE KOD"
              maxLength={20}
              className="w-full bg-black/80 border-2 border-zinc-800 focus:border-lime-400 rounded-2xl px-4 py-3.5 text-white font-mono text-base font-black tracking-widest placeholder:text-zinc-600 focus:outline-none transition-all shadow-inner uppercase"
              required
            />
          </div>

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
