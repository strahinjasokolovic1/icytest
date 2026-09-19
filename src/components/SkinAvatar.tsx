import { getSkin } from '../lib/skins';

type Props = {
  avatarId?: string | null;
  size?: number;
  showGlow?: boolean;
  className?: string;
};

/** Renders a skin scaled to fit a `size` x `size` box, aspect ratio preserved, bottom-aligned. */
export function SkinAvatar({ avatarId, size = 48, showGlow = false, className = '' }: Props) {
  const skin = getSkin(avatarId);
  return (
    <div
      className={`relative inline-flex items-end justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      {showGlow && (
        <div
          aria-hidden
          className="absolute inset-x-[8%] bottom-0 h-[14%] bg-s2s-ink/25"
          style={{ clipPath: 'polygon(6% 0, 100% 0, 94% 100%, 0 100%)' }}
        />
      )}
      <img
        src={skin.src}
        alt={skin.name}
        draggable={false}
        className="relative max-w-full max-h-full object-contain object-bottom select-none"
        style={{ width: '100%', height: '100%' }}
      />
    </div>
  );
}
