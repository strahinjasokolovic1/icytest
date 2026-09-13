import React from 'react';
import { Zap, ArrowUp, AlertTriangle, CircleDot } from 'lucide-react';

export const ControlsGuide: React.FC = () => {
  return (
    <div className="bg-zinc-950/90 border-2 border-lime-500/30 rounded-3xl p-4 shadow-[0_0_30px_rgba(34,197,94,0.1)] w-full text-white">
      {/* 4 Clean Platform Type Badges */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* 1. Normal */}
        <div className="bg-black/60 border border-emerald-500/40 p-3 rounded-2xl flex items-center space-x-3">
          <div className="w-9 h-7 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 border border-emerald-300 flex items-center justify-center shrink-0 shadow">
            <CircleDot className="w-3.5 h-3.5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-black text-white truncate">STANDARD</div>
            <div className="text-[10px] text-zinc-500 font-mono">Normalan skok</div>
          </div>
        </div>

        {/* 2. Vanishing */}
        <div className="bg-black/60 border border-red-500/40 p-3 rounded-2xl flex items-center space-x-3">
          <div className="w-9 h-7 rounded-xl bg-gradient-to-r from-red-600 to-rose-700 border border-red-400 flex items-center justify-center shrink-0 shadow">
            <AlertTriangle className="w-3.5 h-3.5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-black text-red-300 truncate">PUCA</div>
            <div className="text-[10px] text-zinc-500 font-mono">Nestaje 1x</div>
          </div>
        </div>

        {/* 3. Spring */}
        <div className="bg-black/60 border border-yellow-500/40 p-3 rounded-2xl flex items-center space-x-3">
          <div className="w-9 h-7 rounded-xl bg-gradient-to-r from-yellow-400 to-amber-500 border border-yellow-200 flex items-center justify-center shrink-0 shadow">
            <ArrowUp className="w-3.5 h-3.5 text-black stroke-[3]" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-black text-yellow-300 truncate">SUPER SKOK</div>
            <div className="text-[10px] text-zinc-500 font-mono">Visoki odraz</div>
          </div>
        </div>

        {/* 4. Nitro */}
        <div className="bg-black/60 border border-cyan-500/40 p-3 rounded-2xl flex items-center space-x-3">
          <div className="w-9 h-7 rounded-xl bg-gradient-to-r from-cyan-400 via-blue-500 to-purple-600 border border-cyan-200 flex items-center justify-center shrink-0 shadow animate-pulse">
            <Zap className="w-3.5 h-3.5 text-yellow-300 fill-yellow-300" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-black text-cyan-300 truncate">NITRO LET</div>
            <div className="text-[10px] text-zinc-500 font-mono">Resetuje tečnost na nulu (+2000)</div>
          </div>
        </div>
      </div>
    </div>
  );
};
