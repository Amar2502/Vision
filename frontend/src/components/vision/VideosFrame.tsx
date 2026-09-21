"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { LiveBadge } from "@/components/vision/LiveBadge";
import { NO_VIDEO_TRANSCRIPT, summarizeVideo } from "@/lib/vision/api";
import { soundFx } from "@/lib/vision/sound";
import { timeAgo } from "@/lib/vision/helpers";
import type { VideoItem } from "@/lib/vision/types";
import { Play, Sparkles, Tv } from "lucide-react";

function groupVideosBySource(
  videos: VideoItem[] | null
): Map<string, VideoItem[]> | null {
  if (!videos) return null;

  const map = new Map<string, VideoItem[]>();

  for (const v of videos) {
    const src = v.source?.trim() || "Unknown";
    const list = map.get(src);
    if (list) list.push(v);
    else map.set(src, [v]);
  }

  for (const list of map.values()) {
    list.sort(
      (a, b) =>
        new Date(b.published ?? 0).getTime() -
        new Date(a.published ?? 0).getTime()
    );
  }

  return map;
}

interface VideosFrameProps {
  videos: VideoItem[] | null;
  error: boolean;
  live: boolean;
  pulsing: boolean;
}

export function VideosFrame({ videos, error, live, pulsing }: VideosFrameProps) {
  const bySource = useMemo(() => groupVideosBySource(videos), [videos]);
  const sources = useMemo(
    () =>
      bySource
        ? Array.from(bySource.keys()).sort((a, b) => a.localeCompare(b))
        : [],
    [bySource]
  );

  const [activeSource, setActiveSource] = useState("");
  const [activeVideoIdx, setActiveVideoIdx] = useState(0);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [summarizeLoading, setSummarizeLoading] = useState(false);
  const [summarizeError, setSummarizeError] = useState<string | null>(null);
  const [noTranscript, setNoTranscript] = useState(false);

  useEffect(() => {
    if (!sources.length) {
      setActiveSource("");
      setActiveVideoIdx(0);
      return;
    }
    setActiveSource((prev) =>
      prev && sources.includes(prev) ? prev : sources[0]
    );
    setActiveVideoIdx(0);
  }, [sources]);

  const sourceVideos =
    activeSource && bySource ? bySource.get(activeSource) ?? [] : [];
  const safeVideoIdx =
    sourceVideos.length > 0
      ? Math.min(activeVideoIdx, sourceVideos.length - 1)
      : 0;
  const active = sourceVideos[safeVideoIdx] ?? null;
  const count = videos?.length ?? 0;

  useEffect(() => {
    setPopoverOpen(false);
    setAiSummary(null);
    setSummarizeLoading(false);
    setSummarizeError(null);
    setNoTranscript(false);
  }, [active?.id]);

  const fetchVideoSummary = useCallback(async () => {
    if (!active?.id || aiSummary || summarizeLoading || noTranscript) return;

    setSummarizeLoading(true);
    setSummarizeError(null);

    try {
      const result = await summarizeVideo(active.id);
      if (result.trim() === NO_VIDEO_TRANSCRIPT) {
        setNoTranscript(true);
        return;
      }
      setAiSummary(result);
    } catch (err) {
      console.error(err);
      setSummarizeError(
        err instanceof Error ? err.message : "Could not summarize this video."
      );
    } finally {
      setSummarizeLoading(false);
    }
  }, [active?.id, aiSummary, summarizeLoading, noTranscript]);

  const handleSummarizeOpenChange = (open: boolean) => {
    soundFx.playClick();
    setPopoverOpen(open);
    if (open) fetchVideoSummary();
  };

  const switchSource = (source: string) => {
    soundFx.playClick();
    setActiveSource(source);
    setActiveVideoIdx(0);
  };

  return (
    <section className="vision-card flex flex-col col-span-1 sm:col-span-2 h-[440px] max-[640px]:h-[380px] overflow-hidden">
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-2 p-3.5 border-b border-white/10 bg-gray-900/50">
        <div className="flex items-center gap-2 min-w-0">
          <Tv className="w-4 h-4 text-red-400 shrink-0" />
          <h3 className="text-xs font-bold tracking-wider uppercase text-gray-200 truncate m-0">
            Video Briefings
          </h3>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <LiveBadge active={live} pulsing={pulsing} variant="red" />
          <span className="text-[11px] font-mono text-gray-400 bg-gray-900 border border-white/10 px-2 py-0.5 rounded-full min-w-[22px] text-center">
            {videos === null ? "..." : `${count}`}
          </span>
        </div>
      </div>

      {/* Source Tabs */}
      <div
        role="tablist"
        aria-label="Video sources"
        className="flex gap-2 px-3 py-2 border-b border-white/10 bg-gray-950 shrink-0"
      >
        {videos === null ? (
          <span className="text-xs text-gray-500 py-0.5">
            Loading sources...
          </span>
        ) : sources.length === 0 ? (
          <span className="text-xs text-red-400 py-0.5">
            No video sources.
          </span>
        ) : (
          sources.map((source) => {
            const isActive = source === activeSource;
            const sourceCount = bySource?.get(source)?.length ?? 0;
            return (
              <button
                key={source}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => switchSource(source)}
                className={[
                  "inline-flex items-center gap-1.5 py-1 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer",
                  isActive
                    ? "text-white bg-gray-800 border border-white/10"
                    : "text-gray-400 hover:text-gray-200 hover:bg-gray-900",
                ].join(" ")}
              >
                <span>{source}</span>
                <span className="text-[10px] text-gray-500 font-mono">
                  ({sourceCount})
                </span>
              </button>
            );
          })
        )}
      </div>

      {/* Main Embed & Playlist Grid */}
      <div className="flex flex-1 min-h-0">
        <div className="flex-1 min-w-0 bg-black relative overflow-hidden">
          {active?.id ? (
            <>
              <iframe
                key={active.id}
                src={`https://www.youtube.com/embed/${active.id}?autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1`}
                title={active.title}
                allow="autoplay; accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                className="absolute inset-0 w-full h-full border-0"
              />

              <Popover open={popoverOpen} onOpenChange={handleSummarizeOpenChange}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label="Summarize video"
                    className={[
                      "absolute top-3 right-3 z-20 flex items-center justify-center p-1.5 rounded-md border transition-colors cursor-pointer",
                      popoverOpen
                        ? "text-red-400 bg-gray-900 border-red-500/30"
                        : "text-gray-200 bg-gray-950/80 border-white/10 hover:text-red-400 hover:border-red-500/30",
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
                  <PopoverHeader className="shrink-0 gap-1 p-4 border-b border-white/10 bg-gray-950">
                    <PopoverTitle className="flex items-center gap-2 text-xs font-semibold text-red-400 m-0">
                      <Sparkles className="w-3.5 h-3.5" />
                      Video Transcript Summary
                    </PopoverTitle>
                    <p className="text-xs text-gray-400 font-normal leading-snug line-clamp-2 m-0 mt-1">
                      {active.title}
                    </p>
                  </PopoverHeader>
                  <div className="p-4 overflow-y-auto min-h-[120px] max-h-[380px] text-xs leading-relaxed text-gray-300">
                    {summarizeLoading ? (
                      <div className="flex items-center gap-2 text-gray-400">
                        <span className="w-3 h-3 border-2 border-transparent border-t-red-400 rounded-full animate-spin" />
                        Fetching video transcript...
                      </div>
                    ) : noTranscript ? (
                      <p className="text-amber-400 m-0">
                        No transcript available for this video.
                      </p>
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

              <div className="absolute left-0 right-0 bottom-0 pointer-events-none p-3 bg-gradient-to-t from-gray-950 via-gray-950/80 to-transparent">
                <div className="text-[10px] text-gray-400 font-medium mb-0.5">
                  {timeAgo(active.published) || "Recent"}
                </div>
                <div className="text-xs text-white font-semibold leading-snug line-clamp-2">
                  {active.title}
                </div>
              </div>
            </>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-gray-500 text-xs">
              No video available.
            </div>
          )}
        </div>

        {/* Playlist Sidebar */}
        <aside className="w-[180px] max-[640px]:w-[130px] shrink-0 flex flex-col border-l border-white/10 bg-gray-950 overflow-y-auto">
          {sourceVideos.map((v, i) => {
            const isSelected = i === safeVideoIdx;
            return (
              <button
                key={v.id || `${v.link}-${i}`}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setActiveVideoIdx(i);
                }}
                className={[
                  "w-full text-left p-2 border-b border-white/5 transition-colors cursor-pointer group",
                  isSelected
                    ? "bg-gray-800 border-l-2 border-l-red-500"
                    : "hover:bg-gray-900 border-l-2 border-l-transparent",
                ].join(" ")}
              >
                <div className="relative w-full aspect-video rounded-md overflow-hidden bg-black mb-1.5 border border-white/5">
                  {v.id && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`}
                      alt=""
                      className="w-full h-full object-cover block"
                    />
                  )}
                  {isSelected && (
                    <div className="absolute inset-0 bg-red-500/20 flex items-center justify-center">
                      <Play className="w-4 h-4 text-red-500 fill-current" />
                    </div>
                  )}
                </div>
                <div
                  className={[
                    "text-[11px] font-medium leading-tight line-clamp-2 mb-0.5",
                    isSelected ? "text-red-400" : "text-gray-200 group-hover:text-sky-400",
                  ].join(" ")}
                >
                  {v.title}
                </div>
                <div className="text-[10px] text-gray-500">
                  {timeAgo(v.published)}
                </div>
              </button>
            );
          })}
        </aside>
      </div>
    </section>
  );
}
