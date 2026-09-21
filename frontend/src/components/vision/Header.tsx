"use client";

import type { VisionTab } from "@/lib/vision/types";
import { RefreshCw, Newspaper, Bot, Volume2, VolumeX } from "lucide-react";
import { soundFx, useSoundEnabled } from "@/lib/vision/sound";

interface HeaderProps {
  activeTab: VisionTab;
  onTabChange: (tab: VisionTab) => void;
  refreshing: boolean;
  onRefresh: () => void;
  feedCount?: number;
}

const tabs: { id: VisionTab; label: string; icon: typeof Newspaper }[] = [
  { id: "news", label: "News Dashboard", icon: Newspaper },
  { id: "chat", label: "Vision Agent", icon: Bot },
];

export function Header({
  activeTab,
  onTabChange,
  refreshing,
  onRefresh,
  feedCount = 0,
}: HeaderProps) {
  const soundEnabled = useSoundEnabled();

  return (
    <header className="flex items-center justify-between gap-4 mb-5 pb-4 border-b border-white/10 flex-wrap">
      {/* Brand & Identity */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981]" />
        </div>
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-wider text-white m-0 font-sans">
              VISION
            </h1>
            <span className="text-[11px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
              Live Intelligence
            </span>
          </div>
          <p className="text-xs text-gray-400 m-0 font-sans">
            Real-time global news monitoring & AI intelligence dashboard
          </p>
        </div>
      </div>

      {/* Segmented Control Navigation */}
      <nav
        className="flex items-center gap-1 rounded-lg bg-gray-900/90 border border-white/10 p-1"
        aria-label="Main sections"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id !== activeTab) {
                  soundFx.playChirp();
                }
                onTabChange(tab.id);
              }}
              aria-current={active ? "page" : undefined}
              className={[
                "flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-all duration-150 cursor-pointer",
                active
                  ? "bg-gray-800 text-white shadow-sm border border-white/10"
                  : "text-gray-400 hover:text-gray-200 hover:bg-gray-800/50",
              ].join(" ")}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? "text-emerald-400" : ""}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Action Controls */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Global Mute/Unmute Toggle Button */}
        <button
          type="button"
          onClick={() => soundFx.toggle()}
          title={soundEnabled ? "Mute audio synthesizer" : "Unmute audio synthesizer"}
          aria-label={soundEnabled ? "Mute audio" : "Unmute audio"}
          className={[
            "flex items-center gap-1.5 text-xs font-semibold px-2.5 py-2 rounded-md border transition-all cursor-pointer",
            soundEnabled
              ? "bg-gray-900 text-emerald-400 border-white/10 hover:border-emerald-500/40 hover:bg-gray-800"
              : "bg-gray-900 text-gray-500 border-white/10 hover:text-gray-300 hover:bg-gray-800",
          ].join(" ")}
        >
          {soundEnabled ? (
            <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 text-gray-500" />
          )}
          <span className="hidden sm:inline text-[11px] font-mono">
            {soundEnabled ? "AUDIO ON" : "MUTED"}
          </span>
        </button>

        {feedCount > 0 && (
          <span className="text-xs text-gray-400 bg-gray-900 border border-white/10 px-3 py-1.5 rounded-md hidden sm:inline-block font-mono">
            {feedCount} Stories Ingested
          </span>
        )}

        {activeTab === "news" ? (
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onRefresh();
            }}
            disabled={refreshing}
            className="flex items-center gap-2 text-xs font-semibold bg-gray-900 text-gray-200 border border-white/10 hover:border-gray-600 hover:text-white px-3.5 py-2 rounded-md transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-emerald-400 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>{refreshing ? "Syncing..." : "Sync Feeds"}</span>
          </button>
        ) : null}
      </div>
    </header>
  );
}
