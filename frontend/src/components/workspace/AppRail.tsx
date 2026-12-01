"use client";

import type { WorkspaceView } from "@/lib/vision/types";
import {
  Radar,
  Newspaper,
  Globe2,
  Tv,
  Sparkles,
  SlidersHorizontal,
  Bot,
} from "lucide-react";

interface AppRailProps {
  currentView: WorkspaceView;
  onViewChange: (view: WorkspaceView) => void;
  filtersOpen: boolean;
  onToggleFilters: () => void;
  activeFilterCount: number;
  copilotOpen: boolean;
  onToggleCopilot: () => void;
}

const RAIL_ITEMS: {
  id: WorkspaceView;
  label: string;
  short: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "split",
    label: "Command Center",
    short: "Command",
    shortcut: "1",
    icon: Radar,
  },
  {
    id: "feed",
    label: "Editorial Wire",
    short: "Wire",
    shortcut: "2",
    icon: Newspaper,
  },
  {
    id: "globe",
    label: "3D Earth Stage",
    short: "Earth",
    shortcut: "3",
    icon: Globe2,
  },
  {
    id: "videos",
    label: "Broadcast Studio",
    short: "Video",
    shortcut: "4",
    icon: Tv,
  },
  {
    id: "analyst",
    label: "Analyst Studio",
    short: "Analyst",
    shortcut: "5",
    icon: Sparkles,
  },
];

export function AppRail({
  currentView,
  onViewChange,
  filtersOpen,
  onToggleFilters,
  activeFilterCount,
  copilotOpen,
  onToggleCopilot,
}: AppRailProps) {
  return (
    <>
      {/* Desktop Vertical Command Rail */}
      <nav
        aria-label="Primary Workspace Navigation"
        className="hidden md:flex w-14 flex-col items-center justify-between py-3 border-r border-white/[0.06] bg-[#050811] shrink-0 select-none z-20"
      >
        <div className="flex flex-col items-center gap-1.5 w-full px-1.5">
          {RAIL_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onViewChange(item.id)}
                title={`${item.label} (${item.shortcut})`}
                aria-label={`${item.label} (${item.shortcut})`}
                aria-current={active ? "page" : undefined}
                className={`group relative w-full h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                  active
                    ? "bg-sky-500/14 text-sky-300 border border-sky-500/30 shadow-[0_0_20px_rgba(56,189,248,0.12)]"
                    : "text-slate-500 hover:text-slate-200 hover:bg-white/[0.04] border border-transparent"
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute -left-1.5 top-2.5 bottom-2.5 w-0.5 rounded-r bg-sky-400"
                  />
                )}
                <Icon
                  className={`w-4 h-4 transition-colors ${
                    active ? "text-sky-400" : "group-hover:text-slate-200"
                  }`}
                />
                <span className="text-[9px] font-medium tracking-tight leading-none">
                  {item.short}
                </span>
              </button>
            );
          })}
        </div>

        {/* Bottom Utility Triggers */}
        <div className="flex flex-col items-center gap-2 w-full px-1.5">
          <div className="w-7 h-px bg-white/[0.06]" />

          <button
            type="button"
            onClick={onToggleFilters}
            title="Toggle Signal Filters (F)"
            aria-label="Toggle Signal Filters"
            className={`relative w-full h-10 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer border ${
              filtersOpen
                ? "bg-white/[0.08] text-white border-white/[0.14]"
                : "text-slate-500 hover:text-slate-200 hover:bg-white/[0.04] border-transparent"
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="text-[9px] font-medium leading-none">Filter</span>
            {activeFilterCount > 0 && (
              <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-sky-400 ring-2 ring-[#050811]" />
            )}
          </button>

          {currentView !== "analyst" && (
            <button
              type="button"
              onClick={onToggleCopilot}
              title="Toggle Copilot Drawer (C)"
              aria-label="Toggle Copilot Drawer"
              className={`w-full h-10 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer border ${
                copilotOpen
                  ? "bg-sky-500/18 text-sky-300 border-sky-500/35"
                  : "text-slate-500 hover:text-sky-300 hover:bg-sky-500/10 border-transparent"
              }`}
            >
              <Bot className="w-4 h-4" />
              <span className="text-[9px] font-medium leading-none">Agent</span>
            </button>
          )}
        </div>
      </nav>

      {/* Mobile Bottom Navigation Dock */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-[#050811]/95 backdrop-blur-xl border-t border-white/[0.08] px-2 flex items-center justify-around select-none"
      >
        {RAIL_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = currentView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onViewChange(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                active ? "text-sky-400" : "text-slate-500 hover:text-slate-200"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-medium">{item.short}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
