"use client";

import { useState, useMemo, useCallback } from "react";
import type { FeedItem } from "@/lib/vision/types";
import {
  importanceColor,
  importanceLabel,
  isRecent,
  isSummarizableSource,
  stripTags,
  timeAgo,
} from "@/lib/vision/helpers";
import { summarizeArticle } from "@/lib/vision/api";
import { ChatMarkdown } from "@/components/vision/ChatMarkdown";
import {
  Sparkles,
  Bot,
  ExternalLink,
  ArrowUpDown,
  FilterX,
  Clock,
  Copy,
  Check,
  AlertTriangle,
  LayoutGrid,
  Rows3,
  ChevronDown,
  ChevronUp,
  Flame,
  Zap,
  Globe2,
} from "lucide-react";

interface FeedListProps {
  feeds: FeedItem[] | null;
  loading: boolean;
  onAskAgent: (item: FeedItem) => void;
  onCountrySelect: (country: string | null) => void;
  selectedCountry: string | null;
  selectedCategory: string;
  minImportance: number;
  onMinImportanceChange?: (imp: number) => void;
  onResetFilters: () => void;
  mode?: "dock" | "editorial";
}

export function FeedList({
  feeds,
  loading,
  onAskAgent,
  onCountrySelect,
  selectedCountry,
  selectedCategory,
  minImportance,
  onMinImportanceChange,
  onResetFilters,
  mode = "editorial",
}: FeedListProps) {
  const [sortBy, setSortBy] = useState<"latest" | "importance">("latest");
  const [viewStyle, setViewStyle] = useState<"cards" | "wire">(
    mode === "dock" ? "wire" : "cards"
  );

  const sortedFeeds = useMemo(() => {
    if (!feeds) return [];
    const copy = [...feeds];
    if (sortBy === "importance") {
      copy.sort((a, b) => {
        const diff = (b.importance ?? 0) - (a.importance ?? 0);
        if (diff !== 0) return diff;
        return (
          new Date(b.published ?? 0).getTime() -
          new Date(a.published ?? 0).getTime()
        );
      });
    } else {
      copy.sort(
        (a, b) =>
          new Date(b.published ?? 0).getTime() -
          new Date(a.published ?? 0).getTime()
      );
    }
    return copy;
  }, [feeds, sortBy]);

  const metrics = useMemo(() => {
    const list = sortedFeeds;
    const critical = list.filter((f) => (f.importance ?? 0) >= 4).length;
    const breaking = list.filter((f) => isRecent(f.published)).length;
    const regionSet = new Set<string>();
    for (const f of list) {
      if (Array.isArray(f.country)) {
        for (const c of f.country) if (c) regionSet.add(c);
      }
    }
    return { total: list.length, critical, breaking, regions: regionSet.size };
  }, [sortedFeeds]);

  const showHero =
    mode === "editorial" &&
    viewStyle === "cards" &&
    sortedFeeds.length > 3 &&
    !loading;
  const heroItem = showHero ? sortedFeeds[0] : null;
  const gridItems = showHero ? sortedFeeds.slice(1) : sortedFeeds;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#04060b]">
      {/* Control Header */}
      <div className="h-11 px-4 border-b border-white/[0.06] flex items-center justify-between gap-3 text-xs shrink-0 select-none bg-[#060912]/90 backdrop-blur-md">
        <div className="flex items-center gap-2 text-slate-300 min-w-0">
          <span className="font-mono font-bold text-white">
            {sortedFeeds.length}
          </span>
          <span className="text-slate-500 uppercase tracking-wider text-[10px] font-mono">
            Signals
          </span>
          {selectedCategory && (
            <span className="px-2 py-0.5 rounded-md bg-sky-500/12 border border-sky-500/25 text-sky-300 text-[11px] font-medium truncate">
              {selectedCategory}
            </span>
          )}
          {selectedCountry && (
            <span className="px-2 py-0.5 rounded-md bg-emerald-500/12 border border-emerald-500/25 text-emerald-300 text-[11px] font-medium capitalize truncate">
              {selectedCountry}
            </span>
          )}
          {minImportance > 0 && (
            <span className="px-2 py-0.5 rounded-md bg-rose-500/12 border border-rose-500/25 text-rose-300 text-[11px] font-medium shrink-0">
              Threat ≥ {minImportance}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Sort */}
          <div className="flex items-center gap-1 bg-[#0b101b] border border-white/[0.08] rounded-lg px-2 py-1 text-[11px] text-slate-300">
            <ArrowUpDown className="w-3 h-3 text-slate-400" />
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as "latest" | "importance")
              }
              aria-label="Sort dispatches"
              className="bg-[#0b101b] text-slate-200 focus:outline-none cursor-pointer text-[11px]"
            >
              <option value="latest" className="bg-[#0b101b] text-slate-200">
                Chronological
              </option>
              <option value="importance" className="bg-[#0b101b] text-slate-200">
                Highest Threat
              </option>
            </select>
          </div>

          {/* Presentation Switcher */}
          <div
            className="flex items-center p-0.5 rounded-lg bg-[#0b101b] border border-white/[0.08]"
            role="group"
            aria-label="Feed Layout"
          >
            <button
              type="button"
              onClick={() => setViewStyle("cards")}
              title="Briefing Cards"
              aria-label="Briefing Cards"
              className={`p-1 rounded-md transition-colors cursor-pointer ${
                viewStyle === "cards"
                  ? "bg-white/[0.1] text-sky-300"
                  : "text-slate-500 hover:text-slate-200"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewStyle("wire")}
              title="Compact Wire"
              aria-label="Compact Wire"
              className={`p-1 rounded-md transition-colors cursor-pointer ${
                viewStyle === "wire"
                  ? "bg-white/[0.1] text-sky-300"
                  : "text-slate-500 hover:text-slate-200"
              }`}
            >
              <Rows3 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Workspace */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 lg:p-5 space-y-4">
        {/* Editorial Pulse Strip (only in full Wire view) */}
        {mode === "editorial" && !loading && sortedFeeds.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={onResetFilters}
              className="text-left p-3 rounded-xl bg-[#090e1a] border border-white/[0.07] hover:border-white/[0.14] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-500">
                <span>Live Wire</span>
                <Zap className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <div className="font-display text-xl font-bold text-white mt-1 tabular-nums">
                {metrics.total}
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                onMinImportanceChange?.(minImportance >= 4 ? 0 : 4)
              }
              className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                minImportance >= 4
                  ? "bg-rose-500/14 border-rose-500/40"
                  : "bg-[#090e1a] border-white/[0.07] hover:border-rose-500/30"
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-500">
                <span>Priority 4+</span>
                <Flame className="w-3.5 h-3.5 text-rose-400" />
              </div>
              <div className="font-display text-xl font-bold text-rose-300 mt-1 tabular-nums">
                {metrics.critical}
              </div>
            </button>

            <div className="p-3 rounded-xl bg-[#090e1a] border border-white/[0.07]">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-500">
                <span>Breaking &lt;6h</span>
                <Clock className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <div className="font-display text-xl font-bold text-emerald-300 mt-1 tabular-nums">
                {metrics.breaking}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#090e1a] border border-white/[0.07]">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-500">
                <span>Hotspots</span>
                <Globe2 className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <div className="font-display text-xl font-bold text-slate-100 mt-1 tabular-nums">
                {metrics.regions}
              </div>
            </div>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading && (!feeds || feeds.length === 0) ? (
          <div className="space-y-3" aria-label="Loading intelligence wire">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl border border-white/[0.06] bg-[#090e1a] animate-pulse space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <div className="h-3 w-20 rounded bg-white/[0.08]" />
                  <div className="h-3 w-14 rounded bg-white/[0.05]" />
                </div>
                <div className="h-4 w-5/6 rounded bg-white/[0.09]" />
                <div className="h-3 w-2/3 rounded bg-white/[0.05]" />
              </div>
            ))}
          </div>
        ) : sortedFeeds.length === 0 ? (
          <div className="py-20 text-center text-slate-400 text-sm space-y-3 max-w-sm mx-auto">
            <div className="w-11 h-11 rounded-full bg-[#090e1a] border border-white/[0.08] flex items-center justify-center mx-auto text-slate-500">
              <FilterX className="w-5 h-5" />
            </div>
            <p className="text-slate-200 font-medium">
              No intelligence dispatches match current filters.
            </p>
            <button
              type="button"
              onClick={onResetFilters}
              className="px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : viewStyle === "wire" ? (
          /* High-Density Bloomberg Wire Mode */
          <div className="rounded-xl border border-white/[0.07] bg-[#070b14] divide-y divide-white/[0.05] overflow-hidden">
            {sortedFeeds.map((item, idx) => (
              <DispatchCard
                key={`${item.link}-${idx}`}
                item={item}
                variant="wire"
                onAskAgent={onAskAgent}
                onCountrySelect={onCountrySelect}
              />
            ))}
          </div>
        ) : (
          /* Editorial Hero + 2-Column Briefing Grid */
          <div className="space-y-4">
            {heroItem && (
              <DispatchCard
                item={heroItem}
                variant="hero"
                onAskAgent={onAskAgent}
                onCountrySelect={onCountrySelect}
              />
            )}

            <div
              className={`grid gap-3 ${
                mode === "editorial"
                  ? "grid-cols-1 xl:grid-cols-2"
                  : "grid-cols-1"
              }`}
            >
              {gridItems.map((item, idx) => (
                <DispatchCard
                  key={`${item.link}-${idx}`}
                  item={item}
                  variant="card"
                  onAskAgent={onAskAgent}
                  onCountrySelect={onCountrySelect}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function DispatchCard({
  item,
  variant,
  onAskAgent,
  onCountrySelect,
}: {
  item: FeedItem;
  variant: "hero" | "card" | "wire";
  onAskAgent: (item: FeedItem) => void;
  onCountrySelect: (country: string | null) => void;
}) {
  const rssSummary = stripTags(item.summary);
  const recent = isRecent(item.published);
  const canSummarize = isSummarizableSource(item.link);
  const importance = item.importance ?? 0;

  const [briefOpen, setBriefOpen] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [summarizeLoading, setSummarizeLoading] = useState(false);
  const [summarizeError, setSummarizeError] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const toggleBrief = useCallback(async () => {
    const next = !briefOpen;
    setBriefOpen(next);
    if (!next || aiSummary || summarizeLoading) return;

    setSummarizeLoading(true);
    setSummarizeError(null);
    try {
      setAiSummary(await summarizeArticle(item.link));
    } catch (err) {
      setSummarizeError(
        err instanceof Error ? err.message : "Could not synthesize briefing."
      );
    } finally {
      setSummarizeLoading(false);
    }
  }, [briefOpen, aiSummary, summarizeLoading, item.link]);

  const handleCopySummary = async () => {
    if (!aiSummary) return;
    try {
      await navigator.clipboard.writeText(aiSummary);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const countries = Array.isArray(item.country)
    ? item.country.filter(Boolean)
    : [];

  const accentBorder =
    importance >= 5
      ? "border-l-2 border-l-rose-500"
      : importance === 4
      ? "border-l-2 border-l-amber-400"
      : "";

  const isHero = variant === "hero";
  const isWire = variant === "wire";

  return (
    <article
      className={
        isWire
          ? `px-3.5 py-2.5 hover:bg-white/[0.03] transition-colors group ${accentBorder}`
          : isHero
          ? `p-5 rounded-2xl border border-sky-500/25 bg-gradient-to-br from-[#0b1222] via-[#080d19] to-[#060912] hover:border-sky-500/40 transition-all shadow-xl group ${accentBorder}`
          : `p-4 rounded-xl border border-white/[0.07] bg-[#080d18]/85 hover:bg-[#0b1120] hover:border-white/[0.14] transition-all flex flex-col justify-between group ${accentBorder}`
      }
    >
      <div>
        {/* Meta Line */}
        <div className="flex items-center flex-wrap gap-2 text-[11px] mb-1.5">
          {isHero && (
            <span className="px-2 py-0.5 rounded bg-sky-500/18 border border-sky-500/35 text-sky-300 font-mono text-[10px] uppercase tracking-wider font-semibold">
              Lead Dispatch
            </span>
          )}
          <span className="font-semibold text-sky-400">{item.source}</span>
          {item.category && (
            <span className="text-slate-500">· {item.category}</span>
          )}
          <span className="text-slate-500 font-mono inline-flex items-center gap-1">
            <Clock className="w-3 h-3 text-slate-600" />
            {timeAgo(item.published)}
          </span>
          {importance >= 4 && (
            <span
              className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded uppercase inline-flex items-center gap-1"
              style={{
                color: importanceColor(importance),
                background: `${importanceColor(importance)}18`,
                border: `1px solid ${importanceColor(importance)}35`,
              }}
            >
              <AlertTriangle className="w-2.5 h-2.5" />
              {importanceLabel(importance)}
            </span>
          )}
          {recent && (
            <span className="text-[10px] font-mono font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-1.5 py-0.5 rounded uppercase">
              New
            </span>
          )}
        </div>

        {/* Headline */}
        <a
          href={item.link}
          target="_blank"
          rel="noopener noreferrer"
          className={`font-display font-semibold text-slate-100 group-hover:text-sky-300 leading-snug tracking-tight transition-colors block ${
            isHero
              ? "text-lg sm:text-xl mb-2"
              : isWire
              ? "text-[13px] mb-1"
              : "text-sm sm:text-[15px] mb-1.5"
          }`}
        >
          {item.title}
        </a>

        {/* Snippet (Cards & Hero) */}
        {!isWire && rssSummary && (
          <p
            className={`text-slate-400 leading-relaxed mb-3 ${
              isHero ? "text-xs sm:text-sm line-clamp-3" : "text-xs line-clamp-2"
            }`}
          >
            {rssSummary}
          </p>
        )}
      </div>

      {/* Bottom Controls Row */}
      <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
        <div className="flex items-center flex-wrap gap-1.5">
          {countries.slice(0, 3).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onCountrySelect(c)}
              className="text-[11px] text-slate-400 hover:text-sky-200 bg-white/[0.04] hover:bg-sky-500/15 border border-white/[0.06] hover:border-sky-500/30 rounded-md px-2 py-0.5 transition-colors cursor-pointer capitalize"
            >
              {c}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onAskAgent(item)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-sky-300 hover:bg-sky-500/10 px-2 py-1 rounded-md transition-colors cursor-pointer"
          >
            <Bot className="w-3.5 h-3.5 text-sky-400" />
            <span>Copilot</span>
          </button>

          {canSummarize && (
            <button
              type="button"
              onClick={() => void toggleBrief()}
              className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-md transition-colors cursor-pointer ${
                briefOpen
                  ? "bg-amber-500/15 text-amber-300"
                  : "text-slate-400 hover:text-amber-300 hover:bg-amber-500/10"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Brief</span>
              {briefOpen ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          )}

          <a
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open original source"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-200 hover:bg-white/[0.05] transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Inline Expandable Executive Briefing (Replaces cramped popovers) */}
      {briefOpen && (
        <div className="mt-3 p-3.5 rounded-xl bg-[#050810] border border-white/[0.08] text-xs leading-relaxed text-slate-200 space-y-2">
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/[0.06]">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-amber-300 font-semibold">
              <Sparkles className="w-3 h-3" />
              AI Executive Brief
            </span>
            {aiSummary && (
              <button
                type="button"
                onClick={handleCopySummary}
                className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
              >
                {copiedSummary ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span className="text-emerald-300">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            )}
          </div>

          {summarizeLoading ? (
            <div className="flex items-center gap-2 text-slate-400 py-1">
              <span className="w-3.5 h-3.5 border-2 border-slate-700 border-t-sky-400 rounded-full animate-spin" />
              <span>Synthesizing executive brief...</span>
            </div>
          ) : summarizeError ? (
            <p className="text-rose-400 m-0">{summarizeError}</p>
          ) : aiSummary ? (
            <ChatMarkdown content={aiSummary} />
          ) : null}
        </div>
      )}
    </article>
  );
}
