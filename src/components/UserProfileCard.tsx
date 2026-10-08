import React, { useState } from 'react';
import { User } from '../types';
import { Skin, getSkin } from '../lib/skins';
import { updateProfile } from '../lib/gameClient';
import { normalizeUsername, usernameError } from '../lib/username';
import { SkinAvatar } from './SkinAvatar';
import { SkinPicker } from './SkinPicker';
import { StartButton } from './StartButton';
import { StatPlate } from './StatPlate';
import { FitText } from './FitText';
import { Brand } from './Brand';
import { getIsDesktopPlayfield } from '../lib/device';
import { useAutoJump } from '../lib/prefs';
import {
  Copy,
  Check,
  LogOut,
  KeyRound,
  Award,
  Layers,
  Trophy,
  Pencil,
  X,
  Save,
  Loader2,
  Play,
  Zap,
  Shirt,
} from 'lucide-react';

interface UserProfileCardProps {
  user: User;
  rank: number | null;
  onLogout: () => void;
  onPlay: () => void;
  onUserUpdated: (updatedUser: User) => void;
}

export const UserProfileCard: React.FC<UserProfileCardProps> = ({
  user,
  rank,
  onLogout,
  onPlay,
  onUserUpdated,
}) => {
  const [copied, setCopied] = useState(false);
  // 'avatar' opens a character-only picker; 'profile' edits the name and character.
  const [editMode, setEditMode] = useState<'profile' | 'avatar' | null>(null);
  const [newUsername, setNewUsername] = useState(user.username);
  const [selectedAvatar, setSelectedAvatar] = useState<Skin>(
    getSkin(user.avatar)
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoJump, setAutoJump] = useAutoJump();
  const showAutoJump = getIsDesktopPlayfield();

  const copyCode = () => {
    navigator.clipboard.writeText(user.userCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleOpenEdit = (mode: 'profile' | 'avatar') => {
    setNewUsername(user.username);
    setSelectedAvatar(getSkin(user.avatar));
    setError(null);
    setEditMode(mode);
  };
  const closeEdit = () => setEditMode(null);

  const handleSaveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = normalizeUsername(newUsername);
    // Only a changed name is checked, so a player with an older name that the
    // current rule rejects can still change just the avatar.
    const nameError = trimmed === user.username ? null : usernameError(trimmed);
    if (nameError) {
      setError(nameError);
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const data = await updateProfile(user.userCode, trimmed, selectedAvatar.id);
      if (!data.user) {
        throw new Error('Greška pri čuvanju profila');
      }

      onUserUpdated(data.user);
      setEditMode(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Greška pri čuvanju.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <div className="s2s-plate s2s-plate--torn s2s-plate--lg w-full h-full min-h-0">
        <div className="s2s-plate-in p-4 h-full min-h-0 text-s2s-ink flex flex-col items-center text-center relative overflow-hidden">
          <button
            type="button"
            onClick={() => handleOpenEdit('avatar')}
            className="relative cursor-pointer group bg-s2s-blue border-[3px] border-s2s-ink p-3 -rotate-2 hover:rotate-0 transition-[rotate] shadow-[5px_5px_0_var(--color-s2s-yellow)] s2s-focus"
            title="Promeni lika"
            aria-label="Promeni lika"
          >
            <SkinAvatar avatarId={user.avatar} size={70} showGlow />
            <div className="absolute inset-0 bg-s2s-ink/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
              <Shirt className="w-7 h-7 text-s2s-yellow" strokeWidth={3} />
            </div>
            {/* Always visible (touch has no hover): marks the avatar as editable. */}
            <span className="absolute -top-2.5 -right-2.5 bg-s2s-yellow border-2 border-s2s-ink p-1 rotate-6 group-hover:rotate-0 transition-[rotate]">
              <Pencil className="w-3.5 h-3.5 text-s2s-ink" strokeWidth={3} />
            </span>
            {/* Sits where the skin tag used to, so it adds no height to the fixed-height card. */}
            <span className="absolute -bottom-3.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 bg-s2s-yellow text-s2s-ink border-2 border-s2s-ink px-2 py-0.5 text-[10px] font-display font-black uppercase tracking-wider whitespace-nowrap rotate-2 shadow-[2px_2px_0_var(--color-s2s-ink)] group-hover:bg-white transition-colors">
              <Shirt className="w-3 h-3" strokeWidth={3} />
              Promeni lika
            </span>
          </button>

          {/* Name plate */}
          <div className="mt-6 relative w-full max-w-sm">
            <div
              className="bg-s2s-blue text-white px-6 py-3 flex items-center justify-center gap-2 min-w-0 [clip-path:polygon(4.5%_0,78%_10%,98%_27%,96.5%_96%,0_100%)]"
            >
              <h2 className="min-w-0 text-3xl sm:text-4xl font-display font-black uppercase tracking-tight leading-[0.9]">
                <FitText>{user.username}</FitText>
              </h2>
              <button
                onClick={() => handleOpenEdit('profile')}
                className="p-1.5 bg-white text-s2s-ink border-2 border-s2s-ink hover:bg-s2s-yellow transition-colors shrink-0 s2s-focus"
                title="Izmeni nadimak"
              >
                <Pencil className="w-3.5 h-3.5" strokeWidth={3} />
              </button>
            </div>
            {rank && (
              <span className="absolute -top-3 -right-1 bg-s2s-yellow border-2 border-s2s-ink text-s2s-ink font-display font-black px-2.5 py-0.5 text-sm inline-flex items-center gap-1 rotate-3">
                <Trophy className="w-3.5 h-3.5" strokeWidth={3} />#{rank}
              </span>
            )}
          </div>

          <button
            onClick={copyCode}
            className="mt-2 inline-flex items-center space-x-1.5 bg-s2s-blue-dark text-white hover:bg-s2s-blue px-3 py-1 text-xs font-display font-black tracking-wider transition-colors s2s-focus -rotate-2 [clip-path:polygon(4%_0,100%_0,96%_100%,0_100%)]"
            title="Kopiraj kod"
          >
            <KeyRound className="w-3 h-3 text-s2s-yellow" strokeWidth={3} />
            <span>{user.userCode}</span>
            {copied ? <Check className="w-3 h-3 text-s2s-yellow" strokeWidth={3} /> : <Copy className="w-3 h-3" strokeWidth={3} />}
          </button>

          <div className="flex-1 min-h-0 w-full flex items-center justify-center py-2">
          <div className="grid grid-cols-2 gap-3 lg:gap-6 w-full max-w-[16rem] lg:max-w-md">
            <StatPlate
              label="REKORD"
              value={user.highScore.toLocaleString()}
              icon={<Award className="w-3 h-3 lg:w-4 lg:h-4" strokeWidth={3} />}
              plateClassName="s2s-plate--y s2s-tilt-a"
              innerClassName="px-2 py-1.5 lg:px-4 lg:py-2 text-center"
              labelClassName="text-[10px] lg:text-sm text-s2s-blue"
              valueClassName="text-base lg:text-3xl"
            />
            <StatPlate
              label="SPRAT"
              value={user.maxFloor}
              icon={<Layers className="w-3 h-3 lg:w-4 lg:h-4" strokeWidth={3} />}
              plateClassName="s2s-plate--y s2s-tilt-b"
              innerClassName="px-2 py-1.5 lg:px-4 lg:py-2 text-center"
              labelClassName="text-[10px] lg:text-sm text-s2s-blue"
              valueClassName="text-base lg:text-3xl"
            />
          </div>
          </div>

          <div className="pt-2 w-full max-w-sm space-y-2">
            {showAutoJump && (
              <button
                type="button"
                onClick={() => setAutoJump(!autoJump)}
                aria-pressed={autoJump}
                title={autoJump ? 'Isključi auto jump' : 'Uključi auto jump'}
                className={`s2s-btn w-full flex items-center justify-center space-x-1.5 text-xs font-display font-black uppercase s2s-focus ${
                  autoJump ? '!bg-s2s-yellow' : ''
                }`}
              >
                <Zap className={`w-4 h-4 ${autoJump ? 'fill-s2s-ink' : ''}`} strokeWidth={3} />
                <span>AUTO JUMP: {autoJump ? 'UKLJUČEN' : 'ISKLJUČEN'}</span>
              </button>
            )}
            <StartButton onClick={onPlay} />
            <button
              onClick={onLogout}
              className="s2s-btn w-full hover:!bg-s2s-blue hover:!text-white flex items-center justify-center space-x-1.5 text-xs font-display font-black uppercase s2s-focus"
              title="Odjavi se"
            >
              <LogOut className="w-4 h-4" strokeWidth={3} />
              <span>IZLAZ</span>
            </button>
          </div>
        </div>
      </div>

      {/* EDIT PROFILE MODAL */}
      {editMode && (
        <div className="fixed inset-0 bg-s2s-ink/75 flex p-4 z-50 animate-fade-in text-white overflow-y-auto">
          <div className="s2s-plate s2s-plate--torn s2s-plate--lg w-full max-w-md m-auto">
            <div className="s2s-plate-in p-6 text-s2s-ink">
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b-[3px] border-s2s-blue mb-6">
                <div className="flex items-center space-x-2.5">
                  <div className="p-2 bg-s2s-yellow border-[3px] border-s2s-ink -rotate-3">
                    {editMode === 'avatar' ? (
                      <Shirt className="w-4 h-4" strokeWidth={3} />
                    ) : (
                      <Pencil className="w-4 h-4" strokeWidth={3} />
                    )}
                  </div>
                  <h3 className="text-xl font-display font-black uppercase tracking-wide text-s2s-blue">
                    {editMode === 'avatar' ? 'IZABERI LIKA' : 'IZMENA PROFILA'}
                  </h3>
                </div>
                <button
                  onClick={closeEdit}
                  className="s2s-btn !p-1.5 s2s-focus"
                  aria-label="Zatvori"
                >
                  <X className="w-4 h-4" strokeWidth={3} />
                </button>
              </div>

              {error && (
                <div className="mb-5 bg-s2s-error text-white border-[3px] border-s2s-ink p-2.5 text-xs font-body font-bold text-center">
                  {error}
                </div>
              )}

              <form onSubmit={handleSaveProfile} className="space-y-6">
                {/* Username Input */}
                {editMode === 'profile' && (
                <div>
                  <div className="group relative">
                    <label className="s2s-field-label">NADIMAK</label>
                    <input
                      type="text"
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      maxLength={20}
                      placeholder="Unesite novo ime..."
                      className="s2s-field text-base font-bold"
                      required
                    />
                  </div>
                </div>
                )}

                {/* Big preview of the picked character (character-only mode) */}
                {editMode === 'avatar' && (
                  <div className="flex items-center gap-4">
                    <div className="shrink-0 bg-s2s-blue border-[3px] border-s2s-ink p-3 -rotate-2 shadow-[5px_5px_0_var(--color-s2s-yellow)]">
                      <SkinAvatar avatarId={selectedAvatar.id} size={84} showGlow />
                    </div>
                    <div className="min-w-0 text-left">
                      <div className="text-2xl font-display font-black uppercase leading-none">
                        <FitText>
                          <Brand>{selectedAvatar.tag}</Brand>
                        </FitText>
                      </div>
                      <p className="mt-1 text-xs font-body font-bold text-s2s-ink/70">{selectedAvatar.flavor}</p>
                      {selectedAvatar.id === user.avatar && (
                        <span className="mt-2 inline-block bg-s2s-ink text-white text-[10px] font-display font-black uppercase tracking-wider px-2 py-0.5">
                          Trenutni lik
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Skin Selector Grid */}
                <div>
                  {editMode === 'profile' && (
                    <span className="inline-block mb-3 px-3 py-1 bg-s2s-ink text-white text-xs font-display font-black uppercase tracking-wide -rotate-2">
                      IZABERI LIKA
                    </span>
                  )}
                  <SkinPicker
                    selectedId={selectedAvatar.id}
                    onSelect={setSelectedAvatar}
                    size={52}
                    gridClassName="grid grid-cols-2 sm:grid-cols-4 gap-3"
                    className="max-h-[240px] overflow-y-auto p-3 custom-scrollbar"
                    labelClassName="text-[10px]"
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-4 pt-1">
                  <button
                    type="button"
                    onClick={closeEdit}
                    disabled={isSaving}
                    className="w-1/3 s2s-plate s2s-plate--k s2s-press s2s-focus"
                  >
                    <span className="s2s-plate-in py-3 text-xs font-display font-black uppercase tracking-wider flex items-center justify-center hover:[--plate-bg:var(--color-s2s-blue)] hover:[--plate-fg:#ffffff]">
                      OTKAŽI
                    </span>
                  </button>

                  <button
                    type="submit"
                    disabled={isSaving}
                    className="w-2/3 s2s-plate s2s-plate--cta s2s-plate--k s2s-press s2s-focus disabled:opacity-50"
                  >
                    <span className="s2s-plate-in py-3 pr-3 flex items-center justify-center space-x-2 text-xs font-display font-black uppercase tracking-wider [--plate-bg:var(--color-s2s-yellow)] hover:[--plate-bg:var(--color-s2s-blue)] hover:[--plate-fg:#ffffff]">
                      {isSaving ? (
                        <Loader2 className="w-4 h-4 animate-spin" strokeWidth={3} />
                      ) : (
                        <>
                          <Save className="w-4 h-4" strokeWidth={3} />
                          <span>{editMode === 'avatar' ? 'SAČUVAJ LIKA' : 'SAČUVAJ IZMENE'}</span>
                        </>
                      )}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
