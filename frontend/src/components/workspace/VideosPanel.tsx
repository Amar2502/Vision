"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import type { VideoItem } from "@/lib/vision/types";
import { summarizeVideo, NO_VIDEO_TRANSCRIPT } from "@/lib/vision/api";
import { timeAgo } from "@/lib/vision/helpers";
import { ChatMarkdown } from "@/components/vision/ChatMarkdown";
import {
  Tv,
  Sparkles,
  Play,
  ExternalLink,
  Clock,
  Copy,
  Check,
  Radio,
  Bot,
} from "lucide-react";

interface VideosPanelProps {
  videos: VideoItem[] | null;
  loading: boolean;
  onAskPrompt?: (prompt: string) => void;
}

export function VideosPanel({
  videos,
  loading,
  onAskPrompt,
}: VideosPanelProps) {
  const [activeSource, setActiveSource] = useState("");
  const [activeVideoIdx, setActiveVideoIdx] = useState(0);

  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [summarizeLoading, setSummarizeLoading] = useState(false);
  const [summarizeError, setSummarizeError] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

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
    if (
      sources.length > 0 &&
      (!activeSource || !sources.includes(activeSource))
    ) {
      setActiveSource(sources[0]);
      setActiveVideoIdx(0);
    }
  }, [sources, activeSource]);

  const currentVideos = bySource.get(activeSource) || [];
  const currentVideo = currentVideos[activeVideoIdx] || null;

  useEffect(() => {
    setAiSummary(null);
    setSummarizeLoading(false);
    setSummarizeError(null);
    setCopiedSummary(false);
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
        err instanceof Error
          ? err.message
          : "Failed to generate video transcript summary."
      );
    } finally {
      setSummarizeLoading(false);
    }
  }, [currentVideo?.id, aiSummary, summarizeLoading]);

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

  if (loading && (!videos || videos.length === 0)) {
    return (
      <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#04060b] p-4 sm:p-5 gap-4">
        <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-7 w-24 rounded-lg bg-white/[0.06] animate-pulse"
            />
          ))}
        </div>
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-5 min-h-0">
          <div className="lg:col-span-2 space-y-4">
            <div className="aspect-video w-full rounded-2xl bg-[#090e1a] border border-white/[0.06] animate-pulse" />
            <div className="h-20 w-full rounded-2xl bg-[#090e1a] border border-white/[0.06] animate-pulse" />
          </div>
          <div className="rounded-2xl bg-[#090e1a] border border-white/[0.06] p-3 space-y-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-16 rounded-xl bg-white/[0.04] animate-pulse"
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#04060b] p-4 sm:p-5 gap-4">
      {/* Channel Strip */}
      <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3 shrink-0 flex-wrap">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-semibold text-slate-400 uppercase tracking-wider mr-1">
          <Tv className="w-3.5 h-3.5 text-sky-400" />
          Broadcast Desk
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
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer border ${
                activeSource === src
                  ? "bg-sky-500/15 text-sky-300 border-sky-500/40"
                  : "bg-[#090e1a] text-slate-400 hover:text-slate-200 border-white/[0.06]"
              }`}
            >
              {src}{" "}
              <span className="text-[10px] text-slate-500 font-mono ml-0.5">
                {bySource.get(src)?.length ?? 0}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Theater Grid */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-5 min-h-0 overflow-hidden">
        {/* Player + Briefing (2 cols) */}
        <div className="lg:col-span-2 flex flex-col gap-4 min-h-0 overflow-y-auto pr-1">
          {currentVideo ? (
            <>
              <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-black border border-white/[0.08] shadow-2xl shrink-0">
                <iframe
                  key={currentVideo.id}
                  src={`https://www.youtube.com/embed/${currentVideo.id}?autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1`}
                  title={currentVideo.title}
                  allow="autoplay; accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="absolute inset-0 w-full h-full border-0"
                />
              </div>

              {/* Metadata & Action Strip */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 p-4 bg-[#090e1a] rounded-2xl border border-white/[0.07] shrink-0">
                <div className="min-w-0">
                  <h2 className="font-display text-sm sm:text-base font-semibold text-white leading-snug">
                    {currentVideo.title}
                  </h2>
                  <div className="flex items-center flex-wrap gap-2 text-xs text-slate-400 mt-1.5">
                    <span className="inline-flex items-center gap-1 text-sky-400 font-semibold uppercase tracking-wide text-[11px]">
                      <Radio className="w-3 h-3" />
                      {currentVideo.source}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                      <Clock className="w-3 h-3 text-slate-500" />
                      {timeAgo(currentVideo.published)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {onAskPrompt && (
                    <button
                      type="button"
                      onClick={() =>
                        onAskPrompt(
                          `Cross-reference and analyze key intelligence claims from the broadcast "${currentVideo.title}" (${currentVideo.source}).`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-slate-200 text-xs font-medium transition-colors cursor-pointer"
                    >
                      <Bot className="w-3.5 h-3.5 text-sky-400" />
                      <span>Copilot</span>
                    </button>
                  )}

                  <a
                    href={`https://www.youtube.com/watch?v=${currentVideo.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-slate-200 text-xs font-medium transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>YouTube</span>
                  </a>

                  <button
                    type="button"
                    onClick={fetchSummary}
                    disabled={summarizeLoading}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {summarizeLoading ? "Summarizing..." : "Transcript Brief"}
                    </span>
                  </button>
                </div>
              </div>

              {/* Transcript Briefing Box */}
              {(aiSummary || summarizeLoading || summarizeError) && (
                <div className="p-4 rounded-2xl bg-[#090e1a] border border-white/[0.08] text-xs sm:text-sm leading-relaxed text-slate-200 shadow-xl">
                  <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-white/[0.06]">
                    <div className="flex items-center gap-2 text-amber-300 font-mono font-semibold text-[11px] uppercase tracking-wider">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Broadcast Transcript Briefing</span>
                    </div>
                    {aiSummary && (
                      <button
                        type="button"
                        onClick={handleCopySummary}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 px-2 py-0.5 rounded bg-white/[0.05] hover:bg-white/[0.1] transition-colors cursor-pointer"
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
                      <span className="w-3.5 h-3.5 border-2 border-slate-600 border-t-sky-400 rounded-full animate-spin" />
                      <span>
                        Extracting transcript and synthesizing briefing...
                      </span>
                    </div>
                  ) : summarizeError ? (
                    <p className="text-rose-400 m-0">{summarizeError}</p>
                  ) : aiSummary ? (
                    <ChatMarkdown content={aiSummary} />
                  ) : null}
                </div>
              )}
            </>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-slate-500 text-sm gap-2 rounded-2xl border border-white/[0.06] bg-[#090e1a]/50">
              <Tv className="w-6 h-6 text-slate-600" />
              <span>No broadcast streams available.</span>
            </div>
          )}
        </div>

        {/* Broadcast Queue (1 col) */}
        <div className="flex flex-col bg-[#090e1a]/80 rounded-2xl border border-white/[0.07] overflow-hidden min-h-0">
          <div className="px-4 py-3 border-b border-white/[0.06] flex items-center justify-between text-[10px] font-mono font-semibold text-slate-400 uppercase tracking-wider">
            <span>Broadcast Queue</span>
            <span className="text-slate-300">{currentVideos.length}</span>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {currentVideos.map((v, i) => {
              const isSelected = i === activeVideoIdx;
              return (
                <button
                  key={v.id || i}
                  type="button"
                  onClick={() => setActiveVideoIdx(i)}
                  className={`w-full text-left p-2 rounded-xl flex items-start gap-3 transition-all cursor-pointer border ${
                    isSelected
                      ? "bg-sky-500/14 border-sky-500/40 text-white"
                      : "hover:bg-white/[0.04] text-slate-300 border-transparent"
                  }`}
                >
                  <div className="relative w-28 aspect-video rounded-lg overflow-hidden bg-black shrink-0 border border-white/[0.08]">
                    {v.id && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    )}
                    {isSelected && (
                      <div className="absolute inset-0 bg-sky-500/30 flex items-center justify-center">
                        <Play className="w-5 h-5 text-white fill-current drop-shadow" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs sm:text-[13px] font-semibold leading-snug line-clamp-2">
                      {v.title}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1 font-mono">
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
