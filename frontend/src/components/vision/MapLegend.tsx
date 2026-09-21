"use client";

import { useState } from "react";
import { Info, ChevronDown } from "lucide-react";

export function MapLegend() {
  const [open, setOpen] = useState(false);

  return (
    <div className="absolute left-4 bottom-4 z-30 select-none pointer-events-auto">
      {open ? (
        <div className="flex flex-col gap-2 p-3 rounded-xl border border-white/[0.08] bg-slate-950/85 backdrop-blur-xl text-[11px] text-slate-300 shadow-2xl max-w-xs transition-all">
          <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] pb-1.5">
            <span className="font-semibold text-slate-200 text-xs">Globe Visual Key</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-slate-400 hover:text-white cursor-pointer p-0.5"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          <div>
            <div className="text-[10px] text-slate-500 font-medium uppercase mb-1">
              Dispatches Density
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-2 rounded-sm bg-emerald-500/30 border border-emerald-500/40" />
                <span className="text-slate-400">Few</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-2 rounded-sm bg-emerald-500/60 border border-emerald-500/60" />
                <span className="text-slate-400">Moderate</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-2 rounded-sm bg-emerald-500 border border-emerald-400" />
                <span className="text-slate-400">High</span>
              </span>
            </div>
          </div>

          <div>
            <div className="text-[10px] text-slate-500 font-medium uppercase mb-1">
              Earthquakes (Richter)
            </div>
            <div className="flex items-center gap-3 text-xs font-mono">
              <span className="flex items-center gap-1 text-slate-400">
                <span className="w-2 h-2 rounded-full bg-[#a3e635]" /> 2.5+
              </span>
              <span className="flex items-center gap-1 text-slate-400">
                <span className="w-2 h-2 rounded-full bg-[#eab308]" /> 4.0+
              </span>
              <span className="flex items-center gap-1 text-slate-400">
                <span className="w-2 h-2 rounded-full bg-[#f97316]" /> 5.0+
              </span>
              <span className="flex items-center gap-1 text-slate-400">
                <span className="w-2 h-2 rounded-full bg-[#ef4444]" /> 6.0+
              </span>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-white/[0.08] bg-slate-950/70 hover:bg-slate-900/90 backdrop-blur-md text-xs text-slate-400 hover:text-slate-200 shadow-lg cursor-pointer transition-colors"
        >
          <Info className="w-3.5 h-3.5 text-sky-400" />
          <span>Legend</span>
        </button>
      )}
    </div>
  );
}
