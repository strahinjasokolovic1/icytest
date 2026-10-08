import React, { useState } from 'react';
import { User } from '../types';
import { SKINS, Skin } from '../lib/skins';
import { loginWithCode, updateProfile } from '../lib/gameClient';
import { normalizeUsername, usernameError } from '../lib/username';
import { SkinAvatar } from './SkinAvatar';
import { SkinPicker } from './SkinPicker';
import { Brand } from './Brand';
import { KeyRound, Shield, CheckCircle2, RefreshCw, ArrowRight, UserRound } from 'lucide-react';

/** Extra lightning decor, anchored to the screen edges like the original two (never over the form). */
const AUTH_DECOR: { file: string; className: string }[] = [
  { file: 'lightning-top.svg', className: 'right-[6%] top-0 w-20 sm:w-36' },
  { file: 'lightning-bottom.svg', className: 'left-[5%] bottom-0 w-24 sm:w-40' },
  { file: 'lightning-side-r.svg', className: 'right-0 top-[42%] w-16 sm:w-28 hidden sm:block' },
  { file: 'lightning-side-l.svg', className: 'left-0 top-[58%] w-14 sm:w-24 hidden sm:block' },
];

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
        const trimmedName = normalizeUsername(username);
        const nameError = usernameError(trimmedName);
        if (nameError) {
          setError(nameError);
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

  const labelCls = 's2s-field-label flex items-center space-x-1.5';

  return (
    <div className="h-full w-full overflow-y-auto bg-s2s-blue flex flex-col items-center justify-center p-4 selection:bg-s2s-yellow selection:text-black text-white relative overflow-x-hidden font-body">
      <img
        src={`${import.meta.env.BASE_URL}decor/lightning-left.svg`}
        alt=""
        aria-hidden
        className="absolute left-0 top-[6%] w-24 sm:w-40 pointer-events-none"
      />
      <img
        src={`${import.meta.env.BASE_URL}decor/lightning-corner.svg`}
        alt=""
        aria-hidden
        className="absolute right-0 bottom-0 w-20 sm:w-36 pointer-events-none"
      />
      {AUTH_DECOR.map(({ file, className }) => (
        <img
          key={className}
          src={`${import.meta.env.BASE_URL}decor/${file}`}
          alt=""
          aria-hidden
          className={`absolute pointer-events-none ${className}`}
        />
      ))}

      <div className="s2s-plate s2s-plate--torn s2s-plate--lg w-full max-w-md relative z-10 animate-fade-in my-auto">
        <div className="s2s-plate-in p-6 sm:p-8 text-s2s-ink">
          <div className="text-center mb-7">
            <div className="inline-flex items-center justify-center mb-3 bg-s2s-blue border-[3px] border-s2s-ink p-2 -rotate-2">
              <SkinAvatar avatarId={needsProfile ? selectedAvatar.id : 'default'} size={68} showGlow />
            </div>

            <h2 className="text-4xl font-display font-black uppercase tracking-tight text-s2s-blue -rotate-2 leading-none">
              <Brand>S2S</Brand> <span className="text-s2s-ink">Climb</span>
            </h2>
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
                className="s2s-field s2s-field--code text-lg tracking-widest uppercase"
                required
                aria-describedby={needsProfile ? undefined : "s2s-code-hint"}
              />

              {!needsProfile && (
                <p
                  id="s2s-code-hint"
                  className="mt-3 text-xs font-body font-bold leading-snug text-s2s-ink/70"
                >
                  Pristupni kod stiže na vaš mejl nakon prijave na S2S.{' '}
                  <a
                    href="https://s2s.fonis.rs/#/prijava"
                    className="text-s2s-blue underline underline-offset-2 hover:text-s2s-ink"
                  >
                    Prijavite se
                  </a>
                </p>
              )}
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
                      className="s2s-field text-base font-bold"
                      autoFocus
                    />
                  </div>
                </div>

                <div>
                  <span className="inline-block mb-3 px-3 py-1 bg-s2s-ink text-white text-xs font-display font-black uppercase tracking-wide -rotate-2">
                    IZABERI LIKA
                  </span>
                  <SkinPicker
                    selectedId={selectedAvatar.id}
                    onSelect={setSelectedAvatar}
                    size={44}
                    gridClassName="grid grid-cols-4 gap-2.5"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="s2s-plate s2s-plate--cta s2s-plate--k s2s-press s2s-focus w-full disabled:opacity-50"
            >
              <span className="s2s-plate-in py-4 pr-4 flex items-center justify-center space-x-2 text-lg font-display font-black uppercase tracking-wider [--plate-bg:var(--color-s2s-yellow)] hover:[--plate-bg:var(--color-s2s-blue)] hover:[--plate-fg:#ffffff]">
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
