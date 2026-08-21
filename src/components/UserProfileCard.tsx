import React, { useState } from 'react';
import { AVATAR_OPTIONS, AvatarOption, User } from '../types';
import { GuaranaAvatar } from './GuaranaAvatar';
import {
  Copy,
  Check,
  LogOut,
  KeyRound,
  Award,
  Layers,
  Gamepad2,
  Trophy,
  Pencil,
  X,
  Save,
  Loader2,
} from 'lucide-react';

interface UserProfileCardProps {
  user: User;
  rank: number | null;
  onLogout: () => void;
  onUserUpdated: (updatedUser: User) => void;
}

export const UserProfileCard: React.FC<UserProfileCardProps> = ({
  user,
  rank,
  onLogout,
  onUserUpdated,
}) => {
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [newUsername, setNewUsername] = useState(user.username);
  const [selectedAvatar, setSelectedAvatar] = useState<AvatarOption>(
    AVATAR_OPTIONS.find((a) => a.id === user.avatar) || AVATAR_OPTIONS[0]
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const copyCode = () => {
    navigator.clipboard.writeText(user.userCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleOpenEdit = () => {
    setNewUsername(user.username);
    setSelectedAvatar(AVATAR_OPTIONS.find((a) => a.id === user.avatar) || AVATAR_OPTIONS[0]);
    setError(null);
    setIsEditing(true);
  };

  const handleSaveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newUsername.trim();
    if (!trimmed) {
      setError('Unesite nadimak');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const res = await fetch('/api/user/update-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userCode: user.userCode,
          username: trimmed,
          avatar: selectedAvatar.id,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Greška pri čuvanju profila');
      }

      onUserUpdated(data.user);
      setIsEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Greška pri čuvanju.');
    } finally {
      setIsSaving(false);
    }
  };

  const currentAvatarInfo =
    AVATAR_OPTIONS.find((a) => a.id === user.avatar) || AVATAR_OPTIONS[0];

  return (
    <>
      {/* Main Profile Card Container */}
      <div className="bg-zinc-950/90 border-2 border-lime-500/40 rounded-3xl p-4 sm:p-5 shadow-[0_0_30px_rgba(34,197,94,0.15)] w-full relative overflow-hidden backdrop-blur-md text-white">
        <div className="absolute top-0 right-0 w-48 h-48 bg-lime-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          {/* Left: User Avatar & Info */}
          <div className="flex items-center space-x-3.5 w-full sm:w-auto">
            {/* Clickable Avatar to quickly trigger edit */}
            <div
              onClick={handleOpenEdit}
              className="relative cursor-pointer group"
              title="Promeni sovu / avatara"
            >
              <div className="w-14 h-14 rounded-2xl bg-zinc-900 border-2 border-lime-400/80 p-0.5 flex items-center justify-center shadow-[0_0_15px_rgba(34,197,94,0.3)] shrink-0 transition-transform group-hover:scale-105">
                <GuaranaAvatar avatarId={user.avatar} size={48} />
                <div className="absolute inset-0 bg-black/40 rounded-2xl opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                  <Pencil className="w-4 h-4 text-lime-400" />
                </div>
              </div>
              <div className="absolute -bottom-1 -right-1 bg-black border border-lime-400 text-lime-400 text-[8px] font-black px-1 rounded uppercase">
                {currentAvatarInfo.tag}
              </div>
            </div>

            <div className="min-w-0">
              <div className="flex items-center space-x-2">
                <h2 className="text-base sm:text-lg font-black text-white truncate tracking-tight">
                  {user.username}
                </h2>
                {rank && (
                  <span className="bg-yellow-500/20 border border-yellow-500/60 text-yellow-300 font-black px-2 py-0.5 rounded-full text-xs flex items-center space-x-1 shadow">
                    <Trophy className="w-3 h-3 text-yellow-400 fill-yellow-400" />
                    <span>#{rank}</span>
                  </span>
                )}
                {/* Edit Button */}
                <button
                  onClick={handleOpenEdit}
                  className="p-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 hover:border-lime-400 text-zinc-400 hover:text-lime-300 transition-all active:scale-95 ml-1"
                  title="Izmeni ime ili karaktera"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Access Code Button */}
              <div className="flex items-center space-x-1.5 mt-1">
                <button
                  onClick={copyCode}
                  className="inline-flex items-center space-x-1.5 bg-black/80 hover:bg-zinc-900 border border-lime-500/40 hover:border-lime-400 px-2.5 py-0.5 rounded-lg text-xs font-mono font-black text-lime-300 transition-all shadow-inner"
                  title="Kopiraj kod"
                >
                  <KeyRound className="w-3 h-3 text-lime-400" />
                  <span>{user.userCode}</span>
                  {copied ? <Check className="w-3 h-3 text-lime-400" /> : <Copy className="w-3 h-3 text-zinc-500" />}
                </button>
              </div>
            </div>
          </div>

          {/* Center: Quick Stat Pills */}
          <div className="grid grid-cols-3 gap-2 w-full sm:w-auto">
            <div className="bg-black/70 border border-lime-500/30 p-2.5 rounded-2xl text-center min-w-[88px]">
              <span className="text-[9px] text-zinc-400 uppercase font-black flex items-center justify-center gap-1">
                <Award className="w-3 h-3 text-lime-400" /> REKORD
              </span>
              <span className="text-sm font-black text-lime-400 font-mono block">
                {user.highScore.toLocaleString()}
              </span>
            </div>

            <div className="bg-black/70 border border-yellow-500/30 p-2.5 rounded-2xl text-center min-w-[88px]">
              <span className="text-[9px] text-zinc-400 uppercase font-black flex items-center justify-center gap-1">
                <Layers className="w-3 h-3 text-yellow-400" /> SPRAT
              </span>
              <span className="text-sm font-black text-yellow-400 font-mono block">
                L{user.maxFloor}
              </span>
            </div>

            <div className="bg-black/70 border border-emerald-500/30 p-2.5 rounded-2xl text-center min-w-[88px]">
              <span className="text-[9px] text-zinc-400 uppercase font-black flex items-center justify-center gap-1">
                <Gamepad2 className="w-3 h-3 text-emerald-400" /> IGARA
              </span>
              <span className="text-sm font-black text-emerald-300 font-mono block">
                {user.gamesPlayed}
              </span>
            </div>
          </div>

          {/* Logout / Switch User */}
          <button
            onClick={onLogout}
            className="p-2.5 rounded-2xl bg-black/80 hover:bg-red-500/15 border border-zinc-800 hover:border-red-500/50 text-zinc-400 hover:text-red-400 transition-all flex items-center space-x-1.5 text-xs font-black shrink-0 self-stretch sm:self-auto justify-center"
            title="Odjavi se"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* EDIT PROFILE MODAL */}
      {isEditing && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fade-in text-white">
          <div className="bg-zinc-950 border-2 border-lime-500/50 rounded-3xl w-full max-w-md p-6 shadow-[0_0_50px_rgba(34,197,94,0.3)] relative overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800 mb-4">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-lime-500/15 border border-lime-500/40 text-lime-400">
                  <Pencil className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-black uppercase tracking-wider text-white">
                  IZMENA PROFILA
                </h3>
              </div>
              <button
                onClick={() => setIsEditing(false)}
                className="p-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="mb-4 bg-red-500/15 border border-red-500/40 text-red-300 p-2.5 rounded-xl text-xs font-semibold text-center">
                {error}
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              {/* Username Input */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-lime-400 mb-1.5">
                  NADIMAK
                </label>
                <input
                  type="text"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  maxLength={20}
                  placeholder="Unesite novo ime..."
                  className="w-full bg-black/80 border-2 border-zinc-800 focus:border-lime-400 rounded-2xl px-4 py-3 text-white text-sm font-bold placeholder:text-zinc-600 focus:outline-none transition-all shadow-inner"
                  required
                />
                <div className="text-[10px] text-zinc-500 text-right mt-1 font-mono">
                  {newUsername.length}/20 karaktera
                </div>
              </div>

              {/* Avatar Selector Grid */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-lime-400 mb-2">
                  IZABERI SOVU (KARAKTERA)
                </label>
                <div className="grid grid-cols-3 gap-2.5 max-h-[220px] overflow-y-auto pr-1 custom-scrollbar">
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
                        <span className="text-[8px] text-zinc-500 truncate w-full text-center">
                          {avatar.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  disabled={isSaving}
                  className="w-1/3 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 font-black py-3 rounded-2xl border border-zinc-700 text-xs uppercase tracking-wider transition-all"
                >
                  OTKAŽI
                </button>

                <button
                  type="submit"
                  disabled={isSaving}
                  className="w-2/3 bg-gradient-to-r from-lime-500 via-emerald-400 to-lime-400 hover:from-lime-400 hover:to-emerald-300 text-black font-black py-3 rounded-2xl shadow-[0_0_25px_rgba(34,197,94,0.4)] transition-all flex items-center justify-center space-x-2 text-xs uppercase tracking-wider disabled:opacity-50 active:scale-95"
                >
                  {isSaving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>SAČUVAJ IZMENE</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
