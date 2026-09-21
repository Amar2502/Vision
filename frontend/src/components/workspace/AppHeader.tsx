"use client";

import { useRef, useEffect, useState } from "react";
import type { WorkspaceView } from "@/lib/vision/types";
import {
  Columns2,
  ListFilter,
  Globe2,
  Tv,
  Bot,
  RefreshCw,
  Search,
  X,
  Radio,
  Clock,
  Flame,
} from "lucide-react";

interface AppHeaderProps {
  currentView: WorkspaceView;
  onViewChange: (view: WorkspaceView) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  copilotOpen: boolean;
  onToggleCopilot: () => void;
  refreshing: boolean;
  onRefresh: () => void;
  totalArticles: number;
  criticalCount: number;
}

const VIEW_OPTIONS: { id: WorkspaceView; label: string; icon: typeof Columns2 }[] = [
  { id: "split", label: "Split", icon: Columns2 },
  { id: "feed", label: "Intel Feed", icon: ListFilter },
  { id: "globe", label: "3D Globe", icon: Globe2 },
  { id: "videos", label: "Broadcasts", icon: Tv },
];

export function AppHeader({
  currentView,
  onViewChange,
  searchQuery,
  onSearchChange,
  copilotOpen,
  onToggleCopilot,
  refreshing,
  onRefresh,
  totalArticles,
  criticalCount,
}: AppHeaderProps) {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [currentTime, setCurrentTime] = useState<string>("");

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setCurrentTime(now.toUTCString().slice(17, 22) + " UTC");
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  // Keyboard shortcut Ctrl+K / Cmd+K to focus search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <header className="h-14 border-b border-white/[0.06] bg-[#070a11]/90 backdrop-blur-xl px-4 sm:px-5 flex items-center justify-between gap-3 shrink-0 select-none z-30">
      {/* Left: Sleek Brand & Minimal Status */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/25 flex items-center justify-center shadow-[0_0_12px_rgba(56,189,248,0.15)]">
            <Radio className="w-4 h-4 text-sky-400" />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-extrabold tracking-[0.2em] text-sm sm:text-base text-white">
              VISION
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-emerald-400/90 font-medium bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Live
            </span>
          </div>
        </div>

        {criticalCount > 0 && (
          <div className="hidden lg:flex items-center gap-1.5 text-xs text-rose-300 font-medium bg-rose-500/10 border border-rose-500/20 px-2.5 py-0.5 rounded-full">
            <Flame className="w-3.5 h-3.5 text-rose-400" />
            <span>{criticalCount} Critical</span>
          </div>
        )}
      </div>

      {/* Center: Sleek Segmented Switcher Pill */}
      <nav
        className="flex items-center gap-1 bg-slate-900/80 border border-white/[0.08] p-1 rounded-full shadow-inner"
        aria-label="Workspace views"
      >
        {VIEW_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const active = currentView === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onViewChange(opt.id)}
              className={[
                "flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all duration-150 cursor-pointer",
                active
                  ? "bg-slate-800 text-sky-300 border border-sky-500/30 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent",
              ].join(" ")}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? "text-sky-400" : "text-slate-400"}`} />
              <span className="hidden sm:inline">{opt.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right: Search, Clock, Refresh, Copilot */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {/* Sleek Integrated Search Bar */}
        <div className="relative hidden md:block w-48 xl:w-60">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search intel..."
            className="w-full h-8 pl-8 pr-12 text-xs bg-slate-900/60 border border-white/[0.08] rounded-full text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500/60 focus:ring-1 focus:ring-sky-500/20 transition-all font-sans"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-500 font-mono pointer-events-none border border-white/[0.08] px-1.5 py-0.2 rounded">
              ⌘K
            </span>
          )}
        </div>

        {/* Minimal UTC Clock */}
        {currentTime && (
          <span className="hidden xl:flex items-center gap-1.5 text-xs text-slate-400 font-mono bg-slate-900/40 px-2.5 py-1 rounded-full border border-white/[0.06]">
            <Clock className="w-3 h-3 text-slate-500" />
            <span>{currentTime}</span>
          </span>
        )}

        {/* Refresh Button */}
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          title="Refresh intelligence feeds"
          className="h-8 w-8 rounded-full bg-slate-900/60 hover:bg-slate-800 border border-white/[0.08] text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-emerald-400" : ""}`} />
        </button>

        {/* Vision Agent Copilot Button */}
        <button
          type="button"
          onClick={onToggleCopilot}
          title="Toggle AI Intelligence Assistant (C)"
          className={[
            "h-8 px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all duration-150 cursor-pointer border shadow-sm",
            copilotOpen
              ? "bg-sky-500/20 text-sky-300 border-sky-500/50 shadow-[0_0_12px_rgba(56,189,248,0.25)]"
              : "bg-slate-900/80 hover:bg-slate-800 text-slate-200 hover:text-white border-white/[0.08]",
          ].join(" ")}
        >
          <Bot className={`w-3.5 h-3.5 ${copilotOpen ? "text-sky-400" : "text-slate-400"}`} />
          <span className="hidden sm:inline">Agent</span>
          <span className="text-[10px] text-slate-500 font-mono hidden md:inline ml-0.5">
            C
          </span>
        </button>
      </div>
    </header>
  );
}
