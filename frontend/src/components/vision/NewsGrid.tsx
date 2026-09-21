import { useMemo } from "react";
import { CategoryCard } from "@/components/vision/CategoryCard";
import { VideosFrame } from "@/components/vision/VideosFrame";
import { compareFeedItems } from "@/lib/vision/helpers";
import type { FeedItem, VideoItem } from "@/lib/vision/types";

interface NewsGridProps {
  feeds: FeedItem[] | null;
  feedsError: boolean;
  feedsLoading: boolean;
  feedsLive: boolean;
  feedsPulsing: boolean;
  selectedCountry: string | null;
  videos: VideoItem[] | null;
  videosError: boolean;
  videosLive: boolean;
  videosPulsing: boolean;
  onAskAgent?: (item: FeedItem) => void;
}

export function NewsGrid({
  feeds,
  feedsError,
  feedsLoading,
  feedsLive,
  feedsPulsing,
  selectedCountry,
  videos,
  videosError,
  videosLive,
  videosPulsing,
  onAskAgent,
}: NewsGridProps) {
  const grouped = useMemo(() => {
    if (!feeds) return null;
    const map: Record<string, FeedItem[]> = {};
    for (const f of feeds) {
      const key = f.category || "Uncategorized";
      (map[key] = map[key] || []).push(f);
    }

    for (const items of Object.values(map)) {
      items.sort(compareFeedItems);
    }

    return map;
  }, [feeds]);

  const categories = useMemo(() => {
    if (!grouped) return [];
    return Object.keys(grouped).sort((a, b) => {
      const maxA = Math.max(...grouped[a].map((item) => item.importance ?? 0));
      const maxB = Math.max(...grouped[b].map((item) => item.importance ?? 0));
      return maxB - maxA || a.localeCompare(b);
    });
  }, [grouped]);

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(310px,1fr))] gap-4">
      <VideosFrame
        videos={videos}
        error={videosError}
        live={videosLive}
        pulsing={videosPulsing}
      />

      {feedsLoading && (!feeds || feeds.length === 0) ? (
        <div className="col-span-full vision-card py-16 text-center text-gray-400 text-xs">
          <div className="w-7 h-7 border-2 border-transparent border-t-emerald-400 rounded-full animate-spin mx-auto mb-3" />
          <span>Syncing news feeds...</span>
        </div>
      ) : feedsError && feeds === null ? (
        <div className="col-span-full vision-card py-16 text-center text-red-400 text-xs">
          Failed to load news feeds.
        </div>
      ) : categories.length === 0 ? (
        <div className="col-span-full vision-card py-16 text-center text-gray-400 text-xs">
          {feeds && feeds.length === 0
            ? "No news stories available."
            : "No stories match the selected filters."}
        </div>
      ) : grouped ? (
        categories.map((cat) => (
          <CategoryCard
            key={cat}
            category={cat}
            items={grouped[cat]}
            live={feedsLive}
            pulsing={feedsPulsing}
            selectedCountry={selectedCountry}
            onAskAgent={onAskAgent}
          />
        ))
      ) : null}
    </div>
  );
}
