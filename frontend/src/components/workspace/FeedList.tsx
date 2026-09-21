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
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Sparkles,
  Bot,
  ExternalLink,
  ArrowUpDown,
  FilterX,
  Clock,
} from "lucide-react";

interface FeedListProps {
  feeds: FeedItem[] | null;
  loading: boolean;
  onAskAgent: (item: FeedItem) => void;
  onCountrySelect: (country: string | null) => void;
  selectedCountry: string | null;
  selectedCategory: string;
  minImportance: number;
  onResetFilters: () => void;
}

export function FeedList({
  feeds,
  loading,
  onAskAgent,
  onCountrySelect,
  selectedCountry,
  selectedCategory,
  minImportance,
  onResetFilters,
}: FeedListProps) {
  const [sortBy, setSortBy] = useState<"latest" | "importance">("latest");
  const [compact, setCompact] = useState(false);

  // Sorting
  const sortedFeeds = useMemo(() => {
    if (!feeds) return [];
    const copy = [...feeds];
    if (sortBy === "importance") {
      copy.sort((a, b) => (b.importance ?? 0) - (a.importance ?? 0));
    } else {
      copy.sort(
        (a, b) =>
          new Date(b.published ?? 0).getTime() -
          new Date(a.published ?? 0).getTime()
      );
    }
    return copy;
  }, [feeds, sortBy]);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#070a11]">
      {/* Sleek Minimal Control Bar */}
      <div className="h-11 px-4 border-b border-white/[0.06] flex items-center justify-between gap-3 text-xs shrink-0 select-none bg-[#070a11]/95">
        <div className="flex items-center gap-2 text-slate-300">
          <span className="font-semibold text-white">
            {sortedFeeds.length}
          </span>
          <span className="text-slate-500">dispatches</span>
          {selectedCategory && (
            <span className="text-sky-300 font-medium">• {selectedCategory}</span>
          )}
          {selectedCountry && (
            <span className="text-emerald-300 font-medium">• {selectedCountry}</span>
          )}
          {minImportance > 0 && (
            <span className="text-rose-400 font-medium">• Threat ≥ {minImportance}</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Sort Selector */}
          <div className="flex items-center gap-1.5 bg-slate-900/60 border border-white/[0.08] rounded-full px-2.5 py-0.5 text-xs text-slate-300">
            <ArrowUpDown className="w-3 h-3 text-slate-400" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "latest" | "importance")}
              className="bg-transparent text-slate-200 focus:outline-none cursor-pointer text-xs"
            >
              <option value="latest">Latest</option>
              <option value="importance">Highest Threat</option>
            </select>
          </div>

          {/* Density Toggle */}
          <button
            type="button"
            onClick={() => setCompact(!compact)}
            className={`px-2.5 py-0.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
              compact
                ? "bg-slate-800 text-sky-300 border-sky-500/40"
                : "bg-slate-900/60 text-slate-400 border-white/[0.08] hover:text-slate-200"
            }`}
          >
            {compact ? "Compact" : "Standard"}
          </button>
        </div>
      </div>

      {/* Feed Scroll Container */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5">
        {loading && (!feeds || feeds.length === 0) ? (
          <div className="py-24 text-center text-slate-400 text-sm space-y-3">
            <div className="w-8 h-8 border-2 border-slate-700 border-t-sky-400 rounded-full animate-spin mx-auto" />
            <p className="text-xs text-slate-400 font-medium">Connecting to live intelligence feeds...</p>
          </div>
        ) : sortedFeeds.length === 0 ? (
          <div className="py-20 text-center text-slate-400 text-sm space-y-3 max-w-sm mx-auto">
            <div className="w-10 h-10 rounded-full bg-slate-900 border border-white/[0.08] flex items-center justify-center mx-auto text-slate-500">
              <FilterX className="w-5 h-5" />
            </div>
            <p className="text-slate-200 font-medium">No dispatches match the current filters.</p>
            <button
              type="button"
              onClick={onResetFilters}
              className="px-3.5 py-1.5 rounded-full bg-sky-500 hover:bg-sky-400 text-black font-semibold text-xs transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          sortedFeeds.map((item, idx) => (
            <FeedRow
              key={`${item.link}-${idx}`}
              item={item}
              compact={compact}
              onAskAgent={onAskAgent}
              onCountrySelect={onCountrySelect}
            />
          ))
        )}
      </div>
    </div>
  );
}

function FeedRow({
  item,
  compact,
  onAskAgent,
  onCountrySelect,
}: {
  item: FeedItem;
  compact: boolean;
  onAskAgent: (item: FeedItem) => void;
  onCountrySelect: (country: string | null) => void;
}) {
  const rssSummary = stripTags(item.summary);
  const recent = isRecent(item.published);
  const canSummarize = isSummarizableSource(item.link);
  const importance = item.importance ?? 0;

  const [popoverOpen, setPopoverOpen] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [summarizeLoading, setSummarizeLoading] = useState(false);
  const [summarizeError, setSummarizeError] = useState<string | null>(null);

  const fetchSummary = useCallback(async () => {
    if (aiSummary || summarizeLoading) return;
    setSummarizeLoading(true);
    setSummarizeError(null);
    try {
      setAiSummary(await summarizeArticle(item.link));
    } catch (err) {
      setSummarizeError(
        err instanceof Error ? err.message : "Could not summarize article."
      );
    } finally {
      setSummarizeLoading(false);
    }
  }, [aiSummary, summarizeLoading, item.link]);

  const handlePopoverOpen = (open: boolean) => {
    setPopoverOpen(open);
    if (open) fetchSummary();
  };

  const countries = Array.isArray(item.country)
    ? item.country.filter(Boolean)
    : [];

  return (
    <article className="p-3.5 sm:p-4 rounded-xl border border-white/[0.06] bg-slate-900/30 hover:bg-slate-900/60 hover:border-white/[0.12] transition-all duration-150 group">
      <div>
        {/* Sleek Minimal Metadata Header */}
        <div className="flex items-center flex-wrap gap-2 text-xs mb-1.5">
          {/* Source in crisp brand text */}
          <span className="font-semibold text-sky-400 text-xs">
            {item.source}
          </span>

          {/* Category */}
          {item.category && (
            <span className="text-slate-500 font-normal">
              • {item.category}
            </span>
          )}

          {/* Timestamp */}
          <span className="text-slate-500 text-xs flex items-center gap-1 font-mono">
            <Clock className="w-3 h-3 text-slate-600" />
            {timeAgo(item.published)}
          </span>

          {/* Threat Level Badge (Only when relevant: 3+) */}
          {importance >= 4 ? (
            <span
              className="text-[10px] font-semibold px-2 py-0.2 rounded-full uppercase"
              style={{
                color: importanceColor(importance),
                background: `${importanceColor(importance)}18`,
                border: `1px solid ${importanceColor(importance)}35`,
              }}
            >
              {importanceLabel(importance)}
            </span>
          ) : null}

          {recent && (
            <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.2 rounded-full uppercase">
              Breaking
            </span>
          )}
        </div>

        {/* Headline Link */}
        <a
          href={item.link}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm sm:text-[15px] font-semibold text-slate-100 group-hover:text-sky-300 leading-snug tracking-tight transition-colors block mb-1.5"
        >
          {item.title}
        </a>

        {/* Clean Snippet */}
        {!compact && rssSummary && (
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed line-clamp-2 mb-2.5 font-normal">
            {rssSummary}
          </p>
        )}

        {/* Action Toolbar Row */}
        <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
          {/* Country Tags */}
          <div className="flex items-center flex-wrap gap-1">
            {countries.slice(0, 3).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onCountrySelect(c)}
                className="text-[11px] text-slate-400 hover:text-slate-200 bg-slate-800/50 hover:bg-slate-800 border border-white/[0.04] rounded-full px-2 py-0.5 transition-colors cursor-pointer capitalize"
              >
                {c}
              </button>
            ))}
          </div>

          {/* Minimal Sleek Action Buttons */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Ask Copilot */}
            <button
              type="button"
              onClick={() => onAskAgent(item)}
              title="Open analysis with Vision Agent"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-sky-300 hover:bg-sky-500/10 px-2 py-1 rounded-md transition-colors cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5 text-sky-400" />
              <span>Ask Agent</span>
            </button>

            {/* AI Summary Popover */}
            {canSummarize && (
              <Popover open={popoverOpen} onOpenChange={handlePopoverOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    title="Generate AI Summary"
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-amber-300 hover:bg-amber-500/10 px-2 py-1 rounded-md transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span>Summary</span>
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  side="left"
                  align="start"
                  sideOffset={8}
                  className="w-[min(94vw,32rem)] max-w-lg p-0 bg-slate-900/95 border border-white/[0.12] text-slate-100 rounded-xl shadow-2xl overflow-hidden z-50 backdrop-blur-xl"
                >
                  <PopoverHeader className="p-4 border-b border-white/[0.06] bg-slate-950/60 flex flex-col gap-1">
                    <PopoverTitle className="text-xs font-semibold text-sky-400 flex items-center gap-2 m-0 uppercase tracking-wider">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      Executive Summary
                    </PopoverTitle>
                    <p className="text-xs text-slate-300 font-medium truncate m-0">
                      {item.title}
                    </p>
                  </PopoverHeader>
                  <div className="p-4 text-xs sm:text-sm leading-relaxed text-slate-300 max-h-80 overflow-y-auto">
                    {summarizeLoading ? (
                      <div className="flex items-center gap-2.5 text-slate-400">
                        <span className="w-3.5 h-3.5 border-2 border-slate-600 border-t-sky-400 rounded-full animate-spin" />
                        <span>Synthesizing briefing...</span>
                      </div>
                    ) : summarizeError ? (
                      <p className="text-rose-400 m-0">{summarizeError}</p>
                    ) : aiSummary ? (
                      <div className="whitespace-pre-wrap leading-relaxed">{aiSummary}</div>
                    ) : null}
                  </div>
                </PopoverContent>
              </Popover>
            )}

            {/* External Link */}
            <a
              href={item.link}
              target="_blank"
              rel="noopener noreferrer"
              title="Open full dispatch in new tab"
              className="p-1 rounded-md text-slate-500 hover:text-slate-200 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}
