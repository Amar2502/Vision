"use client";

interface StatusBarProps {
  articleCount: number;
  earthquakeCount: number;
  loading: boolean;
  refreshing: boolean;
}

export function StatusBar({
  articleCount,
  earthquakeCount,
  loading,
  refreshing,
}: StatusBarProps) {
  return (
    <footer className="h-8 border-t border-white/[0.06] bg-[#070a11] px-4 flex items-center justify-between text-xs text-slate-400 shrink-0 select-none z-20">
      {/* Left Status */}
      <div className="flex items-center gap-3">
        <span className="flex items-center gap-1.5 text-emerald-400/90 font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          <span>System Live</span>
        </span>
        <span className="text-slate-700 hidden sm:inline">•</span>
        <span className="text-slate-400 hidden sm:inline">
          {articleCount} dispatches
        </span>
        <span className="text-slate-700 hidden md:inline">•</span>
        <span className="text-slate-400 hidden md:inline">
          {earthquakeCount} seismic events
        </span>
      </div>

      {/* Center status message if refreshing/loading */}
      <div className="hidden lg:block text-slate-500 text-xs">
        {loading || refreshing ? (
          <span className="text-sky-400 font-medium animate-pulse">Syncing satellite telemetry...</span>
        ) : null}
      </div>

      {/* Right: Sleek Minimal Shortcut Keycaps */}
      <div className="flex items-center gap-2 text-[11px] text-slate-500">
        <span className="hidden xl:inline">Hotkeys:</span>
        <span className="inline-flex items-center gap-1 text-slate-400">
          <kbd className="px-1.5 py-0.2 rounded bg-slate-900 border border-white/[0.08] font-mono text-[10px]">1</kbd> Split
        </span>
        <span className="inline-flex items-center gap-1 text-slate-400">
          <kbd className="px-1.5 py-0.2 rounded bg-slate-900 border border-white/[0.08] font-mono text-[10px]">2</kbd> Feed
        </span>
        <span className="inline-flex items-center gap-1 text-slate-400">
          <kbd className="px-1.5 py-0.2 rounded bg-slate-900 border border-white/[0.08] font-mono text-[10px]">3</kbd> Globe
        </span>
        <span className="inline-flex items-center gap-1 text-slate-400">
          <kbd className="px-1.5 py-0.2 rounded bg-slate-900 border border-white/[0.08] font-mono text-[10px]">4</kbd> Videos
        </span>
        <span className="inline-flex items-center gap-1 text-slate-400">
          <kbd className="px-1.5 py-0.2 rounded bg-slate-900 border border-white/[0.08] font-mono text-[10px]">C</kbd> Agent
        </span>
      </div>
    </footer>
  );
}
