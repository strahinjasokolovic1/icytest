import React from 'react';

interface GuaranaAvatarProps {
  avatarId?: string;
  className?: string;
  size?: number | string;
  showGlow?: boolean;
}

export const GuaranaAvatar: React.FC<GuaranaAvatarProps> = ({
  avatarId = 'guarana-original',
  className = '',
  size = 48,
  showGlow = false,
}) => {
  // Normalize old avatar IDs to guarana ones if any legacy data exists
  let normalizedId = avatarId;
  if (avatarId === 'frosty' || !avatarId) normalizedId = 'guarana-original';
  else if (avatarId === 'yeti') normalizedId = 'guarana-nosugar';
  else if (avatarId === 'ninja') normalizedId = 'guarana-asiana-kasa';
  else if (avatarId === 'penguin') normalizedId = 'guarana-asiana-neko';
  else if (avatarId === 'fire' || avatarId === 'rocket') normalizedId = 'guarana-asiana-saiyan';

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
    >
      {showGlow && (
        <div className="absolute inset-0 rounded-full bg-lime-500/20 blur-md pointer-events-none" />
      )}
      <svg
        viewBox="0 0 100 100"
        className="w-full h-full drop-shadow-md overflow-visible"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="orig-bg" x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#18181b" />
            <stop offset="100%" stopColor="#050505" />
          </linearGradient>

          <linearGradient id="neon-green" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#84cc16" />
            <stop offset="100%" stopColor="#22c55e" />
          </linearGradient>

          <linearGradient id="yellow-eye" x1="0" y1="0" x2="0" y2="1" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="100%" stopColor="#eab308" />
          </linearGradient>

          <linearGradient id="nosugar-grad" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#27272a" />
            <stop offset="100%" stopColor="#09090b" />
          </linearGradient>

          <linearGradient id="red-stripe" x1="0" y1="0" x2="100" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ef4444" />
            <stop offset="100%" stopColor="#dc2626" />
          </linearGradient>

          <linearGradient id="kasa-straw" x1="0" y1="0" x2="100" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="50%" stopColor="#e2e8f0" />
            <stop offset="100%" stopColor="#06b6d4" />
          </linearGradient>

          <linearGradient id="gold-neko" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="50%" stopColor="#eab308" />
            <stop offset="100%" stopColor="#ca8a04" />
          </linearGradient>

          <linearGradient id="saiyan-hair" x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="50%" stopColor="#f97316" />
            <stop offset="100%" stopColor="#dc2626" />
          </linearGradient>

          <linearGradient id="joker-blue" x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1e3a8a" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
        </defs>

        {/* 1. ORIGINAL NO SLEEP OWL */}
        {normalizedId === 'guarana-original' && (
          <g>
            {/* Outer Head Body */}
            <path
              d="M 22 22 Q 50 12 78 22 Q 90 50 82 82 Q 50 96 18 82 Q 10 50 22 22 Z"
              fill="url(#orig-bg)"
              stroke="#22c55e"
              strokeWidth="3.5"
            />
            {/* Ear Tufts / Feathers */}
            <path d="M 20 25 L 8 8 L 32 20 Z" fill="#09090b" stroke="#22c55e" strokeWidth="2.5" />
            <path d="M 80 25 L 92 8 L 68 20 Z" fill="#09090b" stroke="#22c55e" strokeWidth="2.5" />

            {/* Neon Green Energy Crackles */}
            <path d="M 50 16 L 46 28 L 54 32 L 48 42" stroke="#4ade80" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M 16 60 L 24 64 L 18 72" stroke="#84cc16" strokeWidth="2" strokeLinecap="round" />
            <path d="M 84 60 L 76 64 L 82 72" stroke="#84cc16" strokeWidth="2" strokeLinecap="round" />

            {/* Angry Yellow Owl Eyes (Iconic Guarana shape) */}
            {/* Left Eye */}
            <path d="M 22 42 Q 36 36 46 50 Q 32 60 22 42 Z" fill="url(#yellow-eye)" stroke="#000" strokeWidth="1.5" />
            <circle cx="37" cy="48" r="4.2" fill="#09090b" />
            <circle cx="39" cy="46" r="1.5" fill="#ffffff" />

            {/* Right Eye */}
            <path d="M 78 42 Q 64 36 54 50 Q 68 60 78 42 Z" fill="url(#yellow-eye)" stroke="#000" strokeWidth="1.5" />
            <circle cx="63" cy="48" r="4.2" fill="#09090b" />
            <circle cx="61" cy="46" r="1.5" fill="#ffffff" />

            {/* Yellow Triangle Beak */}
            <polygon points="45,56 55,56 50,70" fill="#eab308" stroke="#000" strokeWidth="1.5" />

            {/* "NO SLEEP" Badge accent at chin */}
            <rect x="28" y="78" width="44" height="12" rx="4" fill="#22c55e" />
            <text x="50" y="87" fill="#050505" fontSize="7" fontWeight="900" textAnchor="middle" fontFamily="sans-serif">
              NO SLEEP
            </text>
          </g>
        )}

        {/* 2. NO SUGAR OWL */}
        {normalizedId === 'guarana-nosugar' && (
          <g>
            {/* Head */}
            <path
              d="M 22 22 Q 50 14 78 22 Q 90 50 82 82 Q 50 95 18 82 Q 10 50 22 22 Z"
              fill="url(#nosugar-grad)"
              stroke="#71717a"
              strokeWidth="3.5"
            />
            {/* Dark Metallic Horns */}
            <path d="M 22 24 L 10 6 L 35 18 Z" fill="#27272a" stroke="#ef4444" strokeWidth="2.5" />
            <path d="M 78 24 L 90 6 L 65 18 Z" fill="#27272a" stroke="#ef4444" strokeWidth="2.5" />

            {/* Red "NO SUGAR" Band Across Forehead */}
            <rect x="18" y="24" width="64" height="15" rx="3" fill="url(#red-stripe)" />
            <text x="50" y="34.5" fill="#ffffff" fontSize="7.5" fontWeight="900" textAnchor="middle" fontFamily="sans-serif">
              NO SUGAR
            </text>

            {/* Metallic Brow Plates */}
            <path d="M 20 40 L 48 46 L 24 48 Z" fill="#52525b" />
            <path d="M 80 40 L 52 46 L 76 48 Z" fill="#52525b" />

            {/* Angry Yellow Eyes */}
            <path d="M 22 47 Q 36 41 46 54 Q 32 63 22 47 Z" fill="url(#yellow-eye)" stroke="#000" strokeWidth="1.5" />
            <circle cx="37" cy="51" r="4.2" fill="#09090b" />
            <circle cx="39" cy="49" r="1.5" fill="#ffffff" />

            <path d="M 78 47 Q 64 41 54 54 Q 68 63 78 47 Z" fill="url(#yellow-eye)" stroke="#000" strokeWidth="1.5" />
            <circle cx="63" cy="51" r="4.2" fill="#09090b" />
            <circle cx="61" cy="49" r="1.5" fill="#ffffff" />

            {/* Yellow Triangle Beak */}
            <polygon points="45,59 55,59 50,72" fill="#eab308" stroke="#000" strokeWidth="1.5" />
          </g>
        )}

        {/* 3. ASIANA SAMURAI (Kasa Hat + Whiskers + Pink/Cyan) */}
        {normalizedId === 'guarana-asiana-kasa' && (
          <g>
            {/* Black Owl Mask/Head */}
            <path
              d="M 24 38 Q 50 32 76 38 Q 88 60 80 84 Q 50 96 20 84 Q 12 60 24 38 Z"
              fill="#09090b"
              stroke="#ec4899"
              strokeWidth="3"
            />

            {/* Samurai Conical Hat (Kasa) */}
            <path d="M 50 2 L 98 34 L 2 34 Z" fill="url(#kasa-straw)" stroke="#09090b" strokeWidth="2.5" />
            <path d="M 50 2 L 50 34" stroke="#09090b" strokeWidth="2" strokeDasharray="3 2" />
            <path d="M 50 2 L 74 34" stroke="#09090b" strokeWidth="1.5" />
            <path d="M 50 2 L 26 34" stroke="#09090b" strokeWidth="1.5" />
            {/* Hat edge banner */}
            <rect x="8" y="32" width="84" height="6" rx="2" fill="#ec4899" />

            {/* Asian Whiskers / Face Paint */}
            <path d="M 12 62 L 28 60 M 10 70 L 26 66" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M 88 62 L 72 60 M 90 70 L 74 66" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />

            {/* Angry Yellow Eyes */}
            <path d="M 24 48 Q 38 42 47 54 Q 34 63 24 48 Z" fill="url(#yellow-eye)" stroke="#000" strokeWidth="1.5" />
            <circle cx="38" cy="52" r="4.2" fill="#09090b" />
            <circle cx="40" cy="50" r="1.5" fill="#ffffff" />

            <path d="M 76 48 Q 62 42 53 54 Q 66 63 76 48 Z" fill="url(#yellow-eye)" stroke="#000" strokeWidth="1.5" />
            <circle cx="62" cy="52" r="4.2" fill="#09090b" />
            <circle cx="60" cy="50" r="1.5" fill="#ffffff" />

            {/* Beak */}
            <polygon points="45,60 55,60 50,72" fill="#eab308" stroke="#000" strokeWidth="1.5" />

            {/* Pink ASIANA Badge */}
            <rect x="28" y="80" width="44" height="11" rx="3" fill="#06b6d4" />
            <text x="50" y="88.5" fill="#000" fontSize="6.5" fontWeight="900" textAnchor="middle" fontFamily="sans-serif">
              ASIANA
            </text>
          </g>
        )}

        {/* 4. ASIANA LUCKY NEKO (Cat Ears + Gold) */}
        {normalizedId === 'guarana-asiana-neko' && (
          <g>
            {/* Cat Ears */}
            {/* Left Ear */}
            <path d="M 18 35 L 12 10 L 38 22 Z" fill="#ffffff" stroke="#eab308" strokeWidth="2.5" />
            <path d="M 20 30 L 16 16 L 34 24 Z" fill="#ef4444" />
            {/* Right Ear */}
            <path d="M 82 35 L 88 10 L 62 22 Z" fill="#ffffff" stroke="#eab308" strokeWidth="2.5" />
            <path d="M 80 30 L 84 16 L 66 24 Z" fill="#ef4444" />

            {/* Golden Head Body */}
            <path
              d="M 22 26 Q 50 18 78 26 Q 90 52 82 82 Q 50 96 18 82 Q 10 52 22 26 Z"
              fill="url(#gold-neko)"
              stroke="#09090b"
              strokeWidth="3.5"
            />

            {/* Black Owl Mask Over Eyes */}
            <path
              d="M 18 42 Q 50 36 82 42 Q 86 64 50 68 Q 14 64 18 42 Z"
              fill="#09090b"
              stroke="#eab308"
              strokeWidth="1.5"
            />

            {/* Kanji / Lucky forehead mark */}
            <text x="50" y="32" fill="#ef4444" fontSize="10" fontWeight="900" textAnchor="middle" fontFamily="sans-serif">
              幸
            </text>

            {/* Cat Neko Whiskers */}
            <path d="M 8 68 L 22 66 M 8 76 L 22 72" stroke="#000" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M 92 68 L 78 66 M 92 76 L 78 72" stroke="#000" strokeWidth="2.5" strokeLinecap="round" />

            {/* Angry Yellow Eyes */}
            <path d="M 24 46 Q 38 40 47 52 Q 34 61 24 46 Z" fill="url(#yellow-eye)" stroke="#000" strokeWidth="1.5" />
            <circle cx="38" cy="50" r="4.2" fill="#09090b" />
            <circle cx="40" cy="48" r="1.5" fill="#ffffff" />

            <path d="M 76 46 Q 62 40 53 52 Q 66 61 76 46 Z" fill="url(#yellow-eye)" stroke="#000" strokeWidth="1.5" />
            <circle cx="62" cy="50" r="4.2" fill="#09090b" />
            <circle cx="60" cy="48" r="1.5" fill="#ffffff" />

            {/* Beak */}
            <polygon points="45,58 55,58 50,71" fill="#eab308" stroke="#000" strokeWidth="1.5" />
          </g>
        )}

        {/* 5. ASIANA SAIYAN / NINJA (Spike Hair + Red Headband + Blue Candy) */}
        {normalizedId === 'guarana-asiana-saiyan' && (
          <g>
            {/* Spiky Anime Hair */}
            <path
              d="M 12 36 L 4 18 L 24 22 L 30 4 L 46 16 L 50 0 L 58 16 L 74 4 L 78 22 L 96 18 L 88 36 Z"
              fill="url(#saiyan-hair)"
              stroke="#09090b"
              strokeWidth="2.5"
            />

            {/* Head Body */}
            <path
              d="M 22 36 Q 50 30 78 36 Q 90 56 82 84 Q 50 96 18 84 Q 10 56 22 36 Z"
              fill="#09090b"
              stroke="#38bdf8"
              strokeWidth="3"
            />

            {/* Red Ninja Headband */}
            <rect x="16" y="32" width="68" height="14" rx="3" fill="#dc2626" stroke="#000" strokeWidth="1.5" />
            {/* Yellow 'G' Emblem */}
            <circle cx="50" cy="39" r="6" fill="#eab308" stroke="#000" strokeWidth="1" />
            <text x="50" y="42.5" fill="#000" fontSize="8" fontWeight="900" textAnchor="middle" fontFamily="sans-serif">
              G
            </text>

            {/* Angry Yellow Eyes */}
            <path d="M 23 50 Q 37 44 47 56 Q 33 65 23 50 Z" fill="url(#yellow-eye)" stroke="#000" strokeWidth="1.5" />
            <circle cx="38" cy="54" r="4.2" fill="#09090b" />
            <circle cx="40" cy="52" r="1.5" fill="#ffffff" />

            <path d="M 77 50 Q 63 44 53 56 Q 67 65 77 50 Z" fill="url(#yellow-eye)" stroke="#000" strokeWidth="1.5" />
            <circle cx="62" cy="54" r="4.2" fill="#09090b" />
            <circle cx="60" cy="52" r="1.5" fill="#ffffff" />

            {/* Beak */}
            <polygon points="45,61 55,61 50,74" fill="#eab308" stroke="#000" strokeWidth="1.5" />

            {/* Lightning bolts */}
            <path d="M 12 55 L 18 60 L 14 68" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
            <path d="M 88 55 L 82 60 L 86 68" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}

        {/* 6. JOKER GUARANA (Nikola Jokić Edition) */}
        {normalizedId === 'guarana-joker' && (
          <g>
            {/* Joker Crown / Jester Points */}
            <path
              d="M 15 28 L 2 12 L 28 18 L 50 4 L 72 18 L 98 12 L 85 28 Z"
              fill="#eab308"
              stroke="#1e3a8a"
              strokeWidth="2.5"
            />
            {/* Crown jewel balls */}
            <circle cx="2" cy="12" r="3.5" fill="#ef4444" />
            <circle cx="50" cy="4" r="3.5" fill="#ef4444" />
            <circle cx="98" cy="12" r="3.5" fill="#ef4444" />

            {/* Navy Head Body */}
            <path
              d="M 20 28 Q 50 20 80 28 Q 90 54 82 82 Q 50 96 18 82 Q 10 54 20 28 Z"
              fill="url(#joker-blue)"
              stroke="#eab308"
              strokeWidth="3.5"
            />

            {/* Joker Angular Yellow Eyes */}
            <path d="M 21 44 Q 36 38 46 52 Q 31 62 21 44 Z" fill="url(#yellow-eye)" stroke="#000" strokeWidth="1.5" />
            <circle cx="36" cy="49" r="4.2" fill="#09090b" />
            <circle cx="38" cy="47" r="1.5" fill="#ffffff" />

            <path d="M 79 44 Q 64 38 54 52 Q 69 62 79 44 Z" fill="url(#yellow-eye)" stroke="#000" strokeWidth="1.5" />
            <circle cx="64" cy="49" r="4.2" fill="#09090b" />
            <circle cx="62" cy="47" r="1.5" fill="#ffffff" />

            {/* Beak */}
            <polygon points="45,58 55,58 50,72" fill="#eab308" stroke="#000" strokeWidth="1.5" />

            {/* JOKER Banner */}
            <rect x="22" y="78" width="56" height="13" rx="3" fill="#ef4444" stroke="#eab308" strokeWidth="1.5" />
            <text x="50" y="87.5" fill="#ffffff" fontSize="8" fontWeight="900" textAnchor="middle" fontFamily="sans-serif">
              JOKER
            </text>
          </g>
        )}
      </svg>
    </div>
  );
};
