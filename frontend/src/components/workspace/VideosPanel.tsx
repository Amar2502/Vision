"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import type { VideoItem } from "@/lib/vision/types";
import { summarizeVideo, NO_VIDEO_TRANSCRIPT } from "@/lib/vision/api";
import { timeAgo } from "@/lib/vision/helpers";
import { Tv, Sparkles, Play, ExternalLink, Clock, Radio } from "lucide-react";

interface VideosPanelProps {
  videos: VideoItem[] | null;
  loading: boolean;
}

export function VideosPanel({ videos, loading }: VideosPanelProps) {
  const [activeSource, setActiveSource] = useState("");
  const [activeVideoIdx, setActiveVideoIdx] = useState(0);

  // AI Summary State
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [summarizeLoading, setSummarizeLoading] = useState(false);
  const [summarizeError, setSummarizeError] = useState<string | null>(null);

  // Group by source
  const bySource = useMemo(() => {
    if (!videos) return new Map<string, VideoItem[]>();
    const map = new Map<string, VideoItem[]>();
    for (const v of videos) {
      const src = v.source?.trim() || "Global";
      const list = map.get(src);
      if (list) list.push(v);
      else map.set(src, [v]);
    }
    return map;
  }, [videos]);

  const sources = useMemo(() => Array.from(bySource.keys()), [bySource]);

  useEffect(() => {
    if (sources.length > 0 && (!activeSource || !sources.includes(activeSource))) {
      setActiveSource(sources[0]);
      setActiveVideoIdx(0);
    }
  }, [sources, activeSource]);

  const currentVideos = bySource.get(activeSource) || [];
  const currentVideo = currentVideos[activeVideoIdx] || null;

  // Reset summary on video switch
  useEffect(() => {
    setAiSummary(null);
    setSummarizeLoading(false);
    setSummarizeError(null);
  }, [currentVideo?.id]);

  const fetchSummary = useCallback(async () => {
    if (!currentVideo?.id || aiSummary || summarizeLoading) return;
    setSummarizeLoading(true);
    setSummarizeError(null);

    try {
      const result = await summarizeVideo(currentVideo.id);
      if (result.trim() === NO_VIDEO_TRANSCRIPT) {
        setSummarizeError("No subtitle transcript available for this broadcast.");
        return;
      }
      setAiSummary(result);
    } catch (err) {
      setSummarizeError(
        err instanceof Error ? err.message : "Failed to generate video transcript summary."
      );
    } finally {
      setSummarizeLoading(false);
    }
  }, [currentVideo?.id, aiSummary, summarizeLoading]);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#070a11] p-4 sm:p-5 gap-4">
      {/* Sleek Channel Switcher Strip */}
      <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3 shrink-0 flex-wrap">
        <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider mr-1">
          Channels:
        </span>
        <div className="flex items-center gap-1.5 flex-wrap">
          {sources.map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => {
                setActiveSource(src);
                setActiveVideoIdx(0);
              }}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer border ${
                activeSource === src
                  ? "bg-slate-800 text-sky-300 border-sky-500/40 shadow-sm"
                  : "bg-slate-900/60 text-slate-400 hover:text-slate-200 border-white/[0.06]"
              }`}
            >
              {src} <span className="text-[11px] text-slate-500 ml-0.5">({bySource.get(src)?.length ?? 0})</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Video View & Playlist Grid */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-5 min-h-0 overflow-hidden">
        {/* Main Player & AI Summary (2 cols) */}
        <div className="lg:col-span-2 flex flex-col gap-4 min-h-0 overflow-y-auto pr-1">
          {currentVideo ? (
            <>
              {/* YouTube Player Container */}
              <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-black border border-white/[0.08] shadow-2xl shrink-0">
                <iframe
                  key={currentVideo.id}
                  src={`https://www.youtube.com/embed/${currentVideo.id}?autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1`}
                  title={currentVideo.title}
                  allow="autoplay; accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="absolute inset-0 w-full h-full border-0"
                />
              </div>

              {/* Title & Metadata */}
              <div className="flex items-start justify-between gap-4 p-3.5 bg-slate-900/40 rounded-xl border border-white/[0.06] shrink-0">
                <div>
                  <h2 className="text-sm sm:text-base font-semibold text-white leading-snug">
                    {currentVideo.title}
                  </h2>
                  <div className="flex items-center gap-2 text-xs text-slate-400 mt-1">
                    <span className="text-sky-400 font-semibold uppercase">
                      {currentVideo.source}
                    </span>
                    <span>• {timeAgo(currentVideo.published)}</span>
                  </div>
                </div>

                {/* Summarize Video Trigger */}
                <button
                  type="button"
                  onClick={fetchSummary}
                  disabled={summarizeLoading}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-500 hover:bg-sky-400 text-black text-xs font-semibold transition-all cursor-pointer shrink-0 disabled:opacity-50 shadow-sm"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{summarizeLoading ? "Summarizing..." : "AI Summary"}</span>
                </button>
              </div>

              {/* AI Transcript Summary Box */}
              {(aiSummary || summarizeLoading || summarizeError) && (
                <div className="p-4 rounded-xl bg-slate-900/80 border border-white/[0.08] text-xs sm:text-sm leading-relaxed text-slate-300 shadow-xl backdrop-blur-md">
                  <div className="flex items-center gap-2 text-sky-400 font-semibold text-xs mb-2">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span>Broadcast Briefing:</span>
                  </div>
                  {summarizeLoading ? (
                    <div className="flex items-center gap-2 text-slate-400">
                      <span className="w-3.5 h-3.5 border-2 border-slate-600 border-t-sky-400 rounded-full animate-spin" />
                      <span>Extracting transcript and analyzing content...</span>
                    </div>
                  ) : summarizeError ? (
                    <p className="text-rose-400 m-0">{summarizeError}</p>
                  ) : (
                    <div className="whitespace-pre-wrap leading-relaxed">{aiSummary}</div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="h-64 flex items-center justify-center text-slate-500 text-sm">
              No broadcast selected.
            </div>
          )}
        </div>

        {/* Playlist Sidebar (1 col) */}
        <div className="flex flex-col bg-slate-900/40 rounded-xl border border-white/[0.06] overflow-hidden min-h-0">
          <div className="p-3 border-b border-white/[0.06] text-xs font-semibold text-slate-300 uppercase tracking-wider">
            Playlist ({currentVideos.length})
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-white/[0.04] p-1.5 space-y-0.5">
            {currentVideos.map((v, i) => {
              const isSelected = i === activeVideoIdx;
              return (
                <button
                  key={v.id || i}
                  type="button"
                  onClick={() => setActiveVideoIdx(i)}
                  className={`w-full text-left p-2.5 rounded-lg flex items-start gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-slate-800 border border-cyan-500/50 text-white shadow-md"
                      : "hover:bg-slate-900/90 text-slate-300 border border-transparent"
                  }`}
                >
                  <div className="relative w-28 aspect-video rounded-lg overflow-hidden bg-black shrink-0 border border-slate-700">
                    {v.id && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    )}
                    {isSelected && (
                      <div className="absolute inset-0 bg-cyan-500/30 flex items-center justify-center">
                        <Play className="w-5 h-5 text-cyan-300 fill-current" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs sm:text-sm font-semibold leading-snug line-clamp-2">
                      {v.title}
                    </div>
                    <div className="text-xs text-slate-400 mt-1 font-mono">
                      {timeAgo(v.published)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
