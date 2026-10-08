import React from 'react';
import { SKINS, Skin } from '../lib/skins';
import { SkinAvatar } from './SkinAvatar';
import { Brand } from './Brand';
import { Check } from 'lucide-react';

interface SkinPickerProps {
  selectedId: string;
  onSelect: (skin: Skin) => void;
  /** pixel size of each preview */
  size: number;
  /** tailwind grid classes for the tile grid */
  gridClassName: string;
  className?: string;
  labelClassName?: string;
}

/** Grid of selectable characters, shared by the login screen and the profile editor. */
export const SkinPicker: React.FC<SkinPickerProps> = ({
  selectedId,
  onSelect,
  size,
  gridClassName,
  className = '',
  labelClassName = 'text-[9px]',
}) => (
  <div className={`${gridClassName} ${className}`}>
    {SKINS.map((skin, i) => {
      const isSelected = selectedId === skin.id;
      return (
        <button
          key={skin.id}
          type="button"
          onClick={() => onSelect(skin)}
          aria-pressed={isSelected}
          className={`relative p-2 border-[3px] border-s2s-ink flex flex-col items-center transition-all s2s-focus ${
            i % 2 === 0 ? '-rotate-2' : 'rotate-2'
          } ${
            isSelected
              ? 'bg-s2s-blue text-white shadow-[4px_4px_0_var(--color-s2s-yellow)] rotate-0'
              : 'bg-white text-s2s-ink shadow-[3px_3px_0_var(--color-s2s-blue-dark)] hover:bg-s2s-yellow/40'
          }`}
        >
          {isSelected && (
            <span className="absolute -top-2.5 -right-2.5 bg-s2s-yellow border-2 border-s2s-ink p-0.5">
              <Check className="w-3 h-3 text-s2s-ink" strokeWidth={4} />
            </span>
          )}
          <SkinAvatar avatarId={skin.id} size={size} />
          <span className={`${labelClassName} font-display font-black uppercase mt-1 truncate w-full text-center`}>
            <Brand>{skin.tag}</Brand>
          </span>
        </button>
      );
    })}
  </div>
);
