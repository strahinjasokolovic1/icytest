// Pre-rendered SVG avatars for ultra-crisp high-FPS Canvas rendering

const getAvatarSvg = (avatarId: string): string => {
  let normalizedId = avatarId;
  if (avatarId === 'frosty' || !avatarId) normalizedId = 'guarana-original';
  else if (avatarId === 'yeti') normalizedId = 'guarana-nosugar';
  else if (avatarId === 'ninja') normalizedId = 'guarana-asiana-kasa';
  else if (avatarId === 'penguin') normalizedId = 'guarana-asiana-neko';
  else if (avatarId === 'fire' || avatarId === 'rocket') normalizedId = 'guarana-asiana-saiyan';

  const defs = `
    <defs>
      <linearGradient id="orig-bg" x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#18181b" />
        <stop offset="100%" stop-color="#050505" />
      </linearGradient>
      <linearGradient id="neon-green" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#84cc16" />
        <stop offset="100%" stop-color="#22c55e" />
      </linearGradient>
      <linearGradient id="yellow-eye" x1="0" y1="0" x2="0" y2="1" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fef08a" />
        <stop offset="100%" stop-color="#eab308" />
      </linearGradient>
      <linearGradient id="nosugar-grad" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#27272a" />
        <stop offset="100%" stop-color="#09090b" />
      </linearGradient>
      <linearGradient id="red-stripe" x1="0" y1="0" x2="100" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#ef4444" />
        <stop offset="100%" stop-color="#dc2626" />
      </linearGradient>
      <linearGradient id="kasa-straw" x1="0" y1="0" x2="100" y2="50" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fde047" />
        <stop offset="50%" stop-color="#e2e8f0" />
        <stop offset="100%" stop-color="#06b6d4" />
      </linearGradient>
      <linearGradient id="gold-neko" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fef08a" />
        <stop offset="50%" stop-color="#eab308" />
        <stop offset="100%" stop-color="#ca8a04" />
      </linearGradient>
      <linearGradient id="saiyan-hair" x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fde047" />
        <stop offset="50%" stop-color="#f97316" />
        <stop offset="100%" stop-color="#dc2626" />
      </linearGradient>
      <linearGradient id="joker-blue" x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#1e3a8a" />
        <stop offset="100%" stop-color="#0f172a" />
      </linearGradient>
    </defs>
  `;

  let body = '';

  if (normalizedId === 'guarana-original') {
    body = `
      <g>
        <path d="M 22 22 Q 50 12 78 22 Q 90 50 82 82 Q 50 96 18 82 Q 10 50 22 22 Z" fill="url(#orig-bg)" stroke="#22c55e" stroke-width="3.5"/>
        <path d="M 20 25 L 8 8 L 32 20 Z" fill="#09090b" stroke="#22c55e" stroke-width="2.5" />
        <path d="M 80 25 L 92 8 L 68 20 Z" fill="#09090b" stroke="#22c55e" stroke-width="2.5" />
        <path d="M 50 16 L 46 28 L 54 32 L 48 42" stroke="#4ade80" stroke-width="2.5" stroke-linecap="round" />
        <path d="M 16 60 L 24 64 L 18 72" stroke="#84cc16" stroke-width="2" stroke-linecap="round" />
        <path d="M 84 60 L 76 64 L 82 72" stroke="#84cc16" stroke-width="2" stroke-linecap="round" />
        <path d="M 22 42 Q 36 36 46 50 Q 32 60 22 42 Z" fill="url(#yellow-eye)" stroke="#000" stroke-width="1.5" />
        <circle cx="37" cy="48" r="4.2" fill="#09090b" />
        <circle cx="39" cy="46" r="1.5" fill="#ffffff" />
        <path d="M 78 42 Q 64 36 54 50 Q 68 60 78 42 Z" fill="url(#yellow-eye)" stroke="#000" stroke-width="1.5" />
        <circle cx="63" cy="48" r="4.2" fill="#09090b" />
        <circle cx="61" cy="46" r="1.5" fill="#ffffff" />
        <polygon points="45,56 55,56 50,70" fill="#eab308" stroke="#000" stroke-width="1.5" />
        <rect x="28" y="78" width="44" height="12" rx="4" fill="#22c55e" />
        <text x="50" y="87" fill="#050505" font-size="7" font-weight="900" text-anchor="middle" font-family="sans-serif">NO SLEEP</text>
      </g>
    `;
  } else if (normalizedId === 'guarana-nosugar') {
    body = `
      <g>
        <path d="M 22 22 Q 50 14 78 22 Q 90 50 82 82 Q 50 95 18 82 Q 10 50 22 22 Z" fill="url(#nosugar-grad)" stroke="#71717a" stroke-width="3.5" />
        <path d="M 22 24 L 10 6 L 35 18 Z" fill="#27272a" stroke="#ef4444" stroke-width="2.5" />
        <path d="M 78 24 L 90 6 L 65 18 Z" fill="#27272a" stroke="#ef4444" stroke-width="2.5" />
        <rect x="18" y="24" width="64" height="15" rx="3" fill="url(#red-stripe)" />
        <text x="50" y="34.5" fill="#ffffff" font-size="7.5" font-weight="900" text-anchor="middle" font-family="sans-serif">NO SUGAR</text>
        <path d="M 20 40 L 48 46 L 24 48 Z" fill="#52525b" />
        <path d="M 80 40 L 52 46 L 76 48 Z" fill="#52525b" />
        <path d="M 22 47 Q 36 41 46 54 Q 32 63 22 47 Z" fill="url(#yellow-eye)" stroke="#000" stroke-width="1.5" />
        <circle cx="37" cy="51" r="4.2" fill="#09090b" />
        <circle cx="39" cy="49" r="1.5" fill="#ffffff" />
        <path d="M 78 47 Q 64 41 54 54 Q 68 63 78 47 Z" fill="url(#yellow-eye)" stroke="#000" stroke-width="1.5" />
        <circle cx="63" cy="51" r="4.2" fill="#09090b" />
        <circle cx="61" cy="49" r="1.5" fill="#ffffff" />
        <polygon points="45,59 55,59 50,72" fill="#eab308" stroke="#000" stroke-width="1.5" />
      </g>
    `;
  } else if (normalizedId === 'guarana-asiana-kasa') {
    body = `
      <g>
        <path d="M 24 38 Q 50 32 76 38 Q 88 60 80 84 Q 50 96 20 84 Q 12 60 24 38 Z" fill="#09090b" stroke="#ec4899" stroke-width="3" />
        <path d="M 50 2 L 98 34 L 2 34 Z" fill="url(#kasa-straw)" stroke="#09090b" stroke-width="2.5" />
        <path d="M 50 2 L 50 34" stroke="#09090b" stroke-width="2" stroke-dasharray="3 2" />
        <path d="M 50 2 L 74 34" stroke="#09090b" stroke-width="1.5" />
        <path d="M 50 2 L 26 34" stroke="#09090b" stroke-width="1.5" />
        <rect x="8" y="32" width="84" height="6" rx="2" fill="#ec4899" />
        <path d="M 12 62 L 28 60 M 10 70 L 26 66" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" />
        <path d="M 88 62 L 72 60 M 90 70 L 74 66" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" />
        <path d="M 24 48 Q 38 42 47 54 Q 34 63 24 48 Z" fill="url(#yellow-eye)" stroke="#000" stroke-width="1.5" />
        <circle cx="38" cy="52" r="4.2" fill="#09090b" />
        <circle cx="40" cy="50" r="1.5" fill="#ffffff" />
        <path d="M 76 48 Q 62 42 53 54 Q 66 63 76 48 Z" fill="url(#yellow-eye)" stroke="#000" stroke-width="1.5" />
        <circle cx="62" cy="52" r="4.2" fill="#09090b" />
        <circle cx="60" cy="50" r="1.5" fill="#ffffff" />
        <polygon points="45,60 55,60 50,72" fill="#eab308" stroke="#000" stroke-width="1.5" />
        <rect x="28" y="80" width="44" height="11" rx="3" fill="#06b6d4" />
        <text x="50" y="88.5" fill="#000" font-size="6.5" font-weight="900" text-anchor="middle" font-family="sans-serif">ASIANA</text>
      </g>
    `;
  } else if (normalizedId === 'guarana-asiana-neko') {
    body = `
      <g>
        <path d="M 18 35 L 12 10 L 38 22 Z" fill="#ffffff" stroke="#eab308" stroke-width="2.5" />
        <path d="M 20 30 L 16 16 L 34 24 Z" fill="#ef4444" />
        <path d="M 82 35 L 88 10 L 62 22 Z" fill="#ffffff" stroke="#eab308" stroke-width="2.5" />
        <path d="M 80 30 L 84 16 L 66 24 Z" fill="#ef4444" />
        <path d="M 22 26 Q 50 18 78 26 Q 90 52 82 82 Q 50 96 18 82 Q 10 52 22 26 Z" fill="url(#gold-neko)" stroke="#09090b" stroke-width="3.5" />
        <path d="M 18 42 Q 50 36 82 42 Q 86 64 50 68 Q 14 64 18 42 Z" fill="#09090b" stroke="#eab308" stroke-width="1.5" />
        <text x="50" y="32" fill="#ef4444" font-size="10" font-weight="900" text-anchor="middle" font-family="sans-serif">幸</text>
        <path d="M 8 68 L 22 66 M 8 76 L 22 72" stroke="#000" stroke-width="2.5" stroke-linecap="round" />
        <path d="M 92 68 L 78 66 M 92 76 L 78 72" stroke="#000" stroke-width="2.5" stroke-linecap="round" />
        <path d="M 24 46 Q 38 40 47 52 Q 34 61 24 46 Z" fill="url(#yellow-eye)" stroke="#000" stroke-width="1.5" />
        <circle cx="38" cy="50" r="4.2" fill="#09090b" />
        <circle cx="40" cy="48" r="1.5" fill="#ffffff" />
        <path d="M 76 46 Q 62 40 53 52 Q 66 61 76 46 Z" fill="url(#yellow-eye)" stroke="#000" stroke-width="1.5" />
        <circle cx="62" cy="50" r="4.2" fill="#09090b" />
        <circle cx="60" cy="48" r="1.5" fill="#ffffff" />
        <polygon points="45,58 55,58 50,71" fill="#eab308" stroke="#000" stroke-width="1.5" />
      </g>
    `;
  } else if (normalizedId === 'guarana-asiana-saiyan') {
    body = `
      <g>
        <path d="M 12 36 L 4 18 L 24 22 L 30 4 L 46 16 L 50 0 L 58 16 L 74 4 L 78 22 L 96 18 L 88 36 Z" fill="url(#saiyan-hair)" stroke="#09090b" stroke-width="2.5" />
        <path d="M 22 36 Q 50 30 78 36 Q 90 56 82 84 Q 50 96 18 84 Q 10 56 22 36 Z" fill="#09090b" stroke="#38bdf8" stroke-width="3" />
        <rect x="16" y="32" width="68" height="14" rx="3" fill="#dc2626" stroke="#000" stroke-width="1.5" />
        <circle cx="50" cy="39" r="6" fill="#eab308" stroke="#000" stroke-width="1" />
        <text x="50" y="42.5" fill="#000" font-size="8" font-weight="900" text-anchor="middle" font-family="sans-serif">G</text>
        <path d="M 23 50 Q 37 44 47 56 Q 33 65 23 50 Z" fill="url(#yellow-eye)" stroke="#000" stroke-width="1.5" />
        <circle cx="38" cy="54" r="4.2" fill="#09090b" />
        <circle cx="40" cy="52" r="1.5" fill="#ffffff" />
        <path d="M 77 50 Q 63 44 53 56 Q 67 65 77 50 Z" fill="url(#yellow-eye)" stroke="#000" stroke-width="1.5" />
        <circle cx="62" cy="54" r="4.2" fill="#09090b" />
        <circle cx="60" cy="52" r="1.5" fill="#ffffff" />
        <polygon points="45,61 55,61 50,74" fill="#eab308" stroke="#000" stroke-width="1.5" />
        <path d="M 12 55 L 18 60 L 14 68" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" />
        <path d="M 88 55 L 82 60 L 86 68" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" />
      </g>
    `;
  } else if (normalizedId === 'guarana-joker') {
    body = `
      <g>
        <path d="M 15 28 L 2 12 L 28 18 L 50 4 L 72 18 L 98 12 L 85 28 Z" fill="#eab308" stroke="#1e3a8a" stroke-width="2.5" />
        <circle cx="2" cy="12" r="3.5" fill="#ef4444" />
        <circle cx="50" cy="4" r="3.5" fill="#ef4444" />
        <circle cx="98" cy="12" r="3.5" fill="#ef4444" />
        <path d="M 20 28 Q 50 20 80 28 Q 90 54 82 82 Q 50 96 18 82 Q 10 54 20 28 Z" fill="url(#joker-blue)" stroke="#eab308" stroke-width="3.5" />
        <path d="M 21 44 Q 36 38 46 52 Q 31 62 21 44 Z" fill="url(#yellow-eye)" stroke="#000" stroke-width="1.5" />
        <circle cx="36" cy="49" r="4.2" fill="#09090b" />
        <circle cx="38" cy="47" r="1.5" fill="#ffffff" />
        <path d="M 79 44 Q 64 38 54 52 Q 69 62 79 44 Z" fill="url(#yellow-eye)" stroke="#000" stroke-width="1.5" />
        <circle cx="64" cy="49" r="4.2" fill="#09090b" />
        <circle cx="62" cy="47" r="1.5" fill="#ffffff" />
        <polygon points="45,58 55,58 50,72" fill="#eab308" stroke="#000" stroke-width="1.5" />
        <rect x="22" y="78" width="56" height="13" rx="3" fill="#ef4444" stroke="#eab308" stroke-width="1.5" />
        <text x="50" y="87.5" fill="#ffffff" font-size="8" font-weight="900" text-anchor="middle" font-family="sans-serif">JOKER</text>
      </g>
    `;
  }

  const svgStr = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      ${defs}
      ${body}
    </svg>
  `;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svgStr)}`;
};

// Cache preloaded Image objects
const avatarImageCache: Record<string, HTMLImageElement> = {};

export const getAvatarImage = (avatarId: string): HTMLImageElement => {
  let normalizedId = avatarId;
  if (avatarId === 'frosty' || !avatarId) normalizedId = 'guarana-original';
  else if (avatarId === 'yeti') normalizedId = 'guarana-nosugar';
  else if (avatarId === 'ninja') normalizedId = 'guarana-asiana-kasa';
  else if (avatarId === 'penguin') normalizedId = 'guarana-asiana-neko';
  else if (avatarId === 'fire' || avatarId === 'rocket') normalizedId = 'guarana-asiana-saiyan';

  if (!avatarImageCache[normalizedId]) {
    const img = new Image();
    img.src = getAvatarSvg(normalizedId);
    avatarImageCache[normalizedId] = img;
  }
  return avatarImageCache[normalizedId];
};
