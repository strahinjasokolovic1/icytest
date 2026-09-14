import React from 'react';

const TILES = [
  { src: '/tiles/normal.png', name: 'STANDARD', hint: '3 skoka — puca i sve ispod' },
  { src: '/tiles/vanishing.png', name: 'PUCA', hint: 'Nestaje 1x' },
  { src: '/tiles/spring.png', name: 'SUPER SKOK', hint: 'Visoki odraz' },
  { src: '/tiles/rocket.png', name: 'NITRO LET', hint: 'Mega skok (+2000)' },
] as const;

export const ControlsGuide: React.FC = () => {
  return (
    <div className="bg-zinc-950/90 border-2 border-lime-500/30 rounded-3xl p-4 shadow-[0_0_30px_rgba(34,197,94,0.1)] w-full text-white">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {TILES.map((tile) => (
          <div
            key={tile.name}
            className="bg-black/60 border border-zinc-700 p-3 rounded-2xl flex items-center space-x-3"
          >
            <img src={tile.src} alt="" className="w-10 h-10 rounded-md shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-black text-white truncate">{tile.name}</div>
              <div className="text-[10px] text-zinc-500 font-mono">{tile.hint}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
