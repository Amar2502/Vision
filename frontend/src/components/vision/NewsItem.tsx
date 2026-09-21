"use client";

import { useCallback, useState } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { summarizeArticle } from "@/lib/vision/api";
import { soundFx } from "@/lib/vision/sound";
import {
  importanceColor,
  importanceLabel,
  isRecent,
  isSummarizableSource,
  stripTags,
  timeAgo,
} from "@/lib/vision/helpers";
import type { FeedItem } from "@/lib/vision/types";
import { Bot, Sparkles, ExternalLink, Globe } from "lucide-react";

interface NewsItemProps {
  item: FeedItem;
  highlighted?: boolean;
  onAskAgent?: (item: FeedItem) => void;
}

export function NewsItem({ item, highlighted = false, onAskAgent }: NewsItemProps) {
  const rssSummary = stripTags(item.summary);
  const recent = isRecent(item.published);
  const canSummarize = isSummarizableSource(item.link);
  const importance = item.importance ?? 0;
  const showImportance = importance >= 3;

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
      console.error(err);
      setSummarizeError(
        err instanceof Error ? err.message : "Could not summarize this article."
      );
    } finally {
      setSummarizeLoading(false);
    }
  }, [aiSummary, summarizeLoading, item.link]);

  const handlePopoverOpenChange = (open: boolean) => {
    soundFx.playClick();
    setPopoverOpen(open);
    if (open) fetchSummary();
  };

  const handleAskClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    soundFx.playClick();
    onAskAgent?.(item);
  };

  const countries = Array.isArray(item.country)
    ? item.country.filter(Boolean)
    : [];

  return (
    <article
      className={[
        "p-3.5 border-b border-white/5 last:border-b-0 transition-colors duration-150 group",
        highlighted
          ? "bg-emerald-500/10 border-l-2 border-l-emerald-500"
          : "hover:bg-gray-800/40 border-l-2 border-l-transparent hover:border-l-sky-500",
      ].join(" ")}
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        {/* Source & Tags */}
        <div className="flex items-center flex-wrap gap-1.5 text-xs">
          <span className="font-semibold text-sky-400">
            {item.source}
          </span>
          {recent && (
            <span className="text-[10px] font-semibold py-0.5 px-1.5 rounded-md uppercase bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              NEW
            </span>
          )}
          {showImportance && (
            <span
              className="text-[10px] font-semibold py-0.5 px-1.5 rounded-md uppercase border"
              style={{
                color: importanceColor(importance),
                borderColor: `${importanceColor(importance)}40`,
                background: `${importanceColor(importance)}15`,
              }}
            >
              {importanceLabel(importance)}
            </span>
          )}
          {countries.length > 0 && (
            <span className="text-[10px] font-medium py-0.5 px-1.5 rounded-md text-gray-300 bg-gray-800 border border-white/10 flex items-center gap-1">
              <Globe className="w-2.5 h-2.5 text-sky-400" />
              {countries.slice(0, 2).join(", ")}
            </span>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 shrink-0">
          {onAskAgent && (
            <button
              type="button"
              onClick={handleAskClick}
              title="Ask Vision Agent about this article"
              className="p-1 rounded-md text-gray-400 hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors cursor-pointer"
            >
              <Bot className="w-4 h-4" />
            </button>
          )}

          {canSummarize && (
            <Popover open={popoverOpen} onOpenChange={handlePopoverOpenChange}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Summarize article"
                  className={[
                    "p-1 rounded-md border transition-colors cursor-pointer",
                    popoverOpen
                      ? "text-emerald-400 bg-emerald-500/15 border-emerald-500/30"
                      : "text-gray-400 bg-gray-900 border-white/10 hover:text-emerald-400 hover:border-emerald-500/30",
                  ].join(" ")}
                >
                  {summarizeLoading ? (
                    <span className="w-3.5 h-3.5 border-2 border-transparent border-t-current rounded-full animate-spin block" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent
                side="left"
                align="start"
                sideOffset={8}
                collisionPadding={12}
                className="w-[min(92vw,32rem)] sm:w-lg max-w-lg max-h-[min(75vh,480px)] p-0 bg-gray-900 text-gray-100 border border-white/10 shadow-2xl rounded-xl overflow-hidden"
              >
                <div className="p-4 border-b border-white/10 bg-gray-950">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 mb-1">
                    <Sparkles className="w-4 h-4" />
                    AI Article Summary
                  </div>
                  <p className="text-xs text-gray-400 font-normal leading-snug line-clamp-2 m-0">
                    {item.title}
                  </p>
                </div>
                <div className="p-4 overflow-y-auto min-h-[120px] max-h-[380px] text-xs leading-relaxed text-gray-300">
                  {summarizeLoading ? (
                    <div className="flex items-center gap-2 text-gray-400">
                      <span className="w-3 h-3 border-2 border-transparent border-t-emerald-400 rounded-full animate-spin" />
                      Analyzing article text...
                    </div>
                  ) : summarizeError ? (
                    <p className="text-red-400 m-0">{summarizeError}</p>
                  ) : aiSummary ? (
                    <div className="whitespace-pre-wrap leading-relaxed">
                      {aiSummary}
                    </div>
                  ) : null}
                </div>
              </PopoverContent>
            </Popover>
          )}
        </div>
      </div>

      {/* Main Headline Link */}
      <a
        href={item.link}
        target="_blank"
        rel="noopener noreferrer"
        className="block no-underline group"
      >
        <h3 className="text-xs font-semibold text-gray-100 leading-snug m-0 mb-1.5 group-hover:text-sky-400 transition-colors flex items-start justify-between gap-1.5">
          <span>{item.title}</span>
          <ExternalLink className="w-3 h-3 text-gray-500 group-hover:text-sky-400 shrink-0 mt-0.5" />
        </h3>
        {rssSummary && (
          <p className="text-[11.5px] text-gray-400 leading-normal m-0 mb-2 line-clamp-2">
            {rssSummary}
          </p>
        )}
      </a>

      <div className="text-[10px] text-gray-500">
        {timeAgo(item.published)}
      </div>
    </article>
  );
}
