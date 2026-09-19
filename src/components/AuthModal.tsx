import React, { useState } from 'react';
import { User } from '../types';
import { SKINS, Skin } from '../lib/skins';
import { loginWithCode, updateProfile } from '../lib/gameClient';
import { SkinAvatar } from './SkinAvatar';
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
  const [selectedAvatar, setSelectedAvatar] = useState<Skin>(SKINS[0]);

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
      setSelectedAvatar(SKINS[0]);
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

  const labelCls =
    'absolute -top-3 left-3 z-10 px-3.5 py-1 bg-s2s-blue text-white font-display font-black uppercase text-[13px] tracking-wide -rotate-[1.2deg] flex items-center space-x-1.5 transition-colors group-focus-within:bg-s2s-yellow group-focus-within:text-s2s-blue-dark [clip-path:polygon(0_32%,7%_6%,32%_16%,53%_0,88%_14%,100%_50%,92%_100%,64%_88%,38%_100%,10%_86%)]';
  const inputCls =
    'w-full bg-white border-[3px] border-s2s-ink shadow-[5px_5px_0_var(--color-s2s-yellow)] px-4 pt-5 pb-3 text-s2s-ink font-body placeholder:text-black/40 focus:outline-none focus:bg-s2s-paper transition-colors';

  return (
    <div className="min-h-screen w-full bg-s2s-blue flex flex-col items-center justify-center p-4 selection:bg-s2s-yellow selection:text-black text-white relative overflow-x-hidden font-body">
      <img
        src={`${import.meta.env.BASE_URL}decor/lightning-05.svg`}
        alt=""
        aria-hidden
        className="absolute left-[4%] top-[12%] w-20 sm:w-32 opacity-90 pointer-events-none -rotate-12"
      />
      <img
        src={`${import.meta.env.BASE_URL}decor/star-02.svg`}
        alt=""
        aria-hidden
        className="absolute right-[5%] bottom-[10%] w-16 sm:w-28 pointer-events-none rotate-6"
      />

      <div className="s2s-plate s2s-plate--torn s2s-plate--lg w-full max-w-md relative z-10 animate-fade-in my-auto">
        <div className="s2s-plate-in p-6 sm:p-8 text-s2s-ink">
          <div className="text-center mb-7">
            <div className="inline-flex items-center justify-center mb-3 bg-s2s-blue border-[3px] border-s2s-ink p-2 -rotate-2">
              <SkinAvatar avatarId={needsProfile ? selectedAvatar.id : 'default'} size={68} showGlow />
            </div>

            <h2 className="text-4xl font-display font-black uppercase tracking-tight text-s2s-blue -rotate-2 leading-none">
              S2S <span className="text-s2s-ink">Climb</span>
            </h2>
            <p className="mt-3 text-xs text-s2s-blue-dark font-body font-bold">
              {needsProfile
                ? 'Prvi put na ovom kodu — izaberi nadimak i lika.'
                : 'Unesite kod koji ste dobili. Nema registracije.'}
            </p>
          </div>

          {error && (
            <div className="mb-5 bg-s2s-error text-white border-[3px] border-s2s-ink p-3 text-xs font-body font-bold text-center flex items-center justify-center space-x-1.5">
              <Shield className="w-4 h-4 shrink-0" strokeWidth={3} />
              <span>{error}</span>
            </div>
          )}

          {successNotice && (
            <div className="mb-5 bg-s2s-yellow text-s2s-ink border-[3px] border-s2s-ink p-3 text-xs font-display font-black uppercase text-center flex items-center justify-center space-x-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={3} />
              <span>{successNotice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="group relative">
              <label className={labelCls}>
                <KeyRound className="w-3.5 h-3.5" strokeWidth={3} />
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
                className={`${inputCls} font-display text-lg font-black tracking-widest uppercase`}
                required
              />
            </div>

            {needsProfile && (
              <div className="space-y-6 animate-fade-in">
                <div>
                  <div className="group relative">
                    <label className={labelCls}>
                      <UserRound className="w-3.5 h-3.5" strokeWidth={3} />
                      <span>NADIMAK</span>
                    </label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Unesite nadimak"
                      maxLength={20}
                      className={`${inputCls} text-base font-bold`}
                      autoFocus
                    />
                  </div>
                  <div className="text-[10px] text-s2s-blue-dark text-right mt-2 font-body font-bold">{username.length}/20</div>
                </div>

                <div>
                  <span className="inline-block mb-3 px-3 py-1 bg-s2s-ink text-white text-xs font-display font-black uppercase tracking-wide -rotate-2">
                    IZABERI LIKA
                  </span>
                  <div className="grid grid-cols-4 gap-2.5">
                    {SKINS.map((avatar, i) => {
                      const isSelected = selectedAvatar.id === avatar.id;
                      return (
                        <button
                          key={avatar.id}
                          type="button"
                          onClick={() => setSelectedAvatar(avatar)}
                          className={`p-2 border-[3px] border-s2s-ink flex flex-col items-center transition-all s2s-focus ${
                            i % 2 === 0 ? '-rotate-2' : 'rotate-2'
                          } ${
                            isSelected
                              ? 'bg-s2s-blue text-white shadow-[4px_4px_0_var(--color-s2s-yellow)] rotate-0'
                              : 'bg-white text-s2s-ink shadow-[3px_3px_0_var(--color-s2s-blue-dark)] hover:bg-s2s-yellow/40'
                          }`}
                        >
                          <SkinAvatar avatarId={avatar.id} size={44} />
                          <span className="text-[9px] font-display font-black uppercase mt-1 truncate w-full text-center">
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
              className="s2s-plate s2s-plate--cta s2s-plate--k s2s-press s2s-focus w-full disabled:opacity-50"
            >
              <span className="s2s-plate-in py-4 pr-4 flex items-center justify-center space-x-2 text-lg font-display font-black uppercase tracking-wider [--plate-bg:var(--color-s2s-yellow)] hover:[--plate-bg:var(--color-s2s-blue)] hover:[--plate-fg:var(--color-s2s-white)]">
                {loading ? (
                  <RefreshCw className="w-5 h-5 animate-spin" strokeWidth={3} />
                ) : (
                  <>
                    <ArrowRight className="w-5 h-5" strokeWidth={3} />
                    <span>PRIJAVI SE</span>
                  </>
                )}
              </span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
