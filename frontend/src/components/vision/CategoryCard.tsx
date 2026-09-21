import { NewsItem } from "@/components/vision/NewsItem";
import { LiveBadge } from "@/components/vision/LiveBadge";
import type { FeedItem } from "@/lib/vision/types";

interface CategoryCardProps {
  category: string;
  items: FeedItem[];
  live: boolean;
  pulsing: boolean;
  selectedCountry: string | null;
  onAskAgent?: (item: FeedItem) => void;
}

export function CategoryCard({
  category,
  items,
  live,
  pulsing,
  selectedCountry,
  onAskAgent,
}: CategoryCardProps) {
  return (
    <section className="vision-card flex flex-col h-[440px] max-[640px]:h-[380px] overflow-hidden">
      {/* Category Header */}
      <div className="flex items-center justify-between gap-2 p-3.5 border-b border-white/10 bg-gray-900/50">
        <h3 className="text-xs font-bold tracking-wider uppercase text-gray-200 truncate m-0">
          {category}
        </h3>
        <div className="flex items-center gap-2 shrink-0">
          <LiveBadge active={live} pulsing={pulsing} />
          <span className="text-[11px] font-mono text-gray-400 bg-gray-900 border border-white/10 px-2 py-0.5 rounded-full min-w-[22px] text-center">
            {items.length}
          </span>
        </div>
      </div>

      {/* Feed List */}
      <div className="flex-1 overflow-y-auto py-1">
        {items.length ? (
          items.map((item, idx) => (
            <NewsItem
              key={`${item.link}-${idx}`}
              item={item}
              highlighted={
                selectedCountry !== null &&
                Boolean(item.country?.includes(selectedCountry))
              }
              onAskAgent={onAskAgent}
            />
          ))
        ) : (
          <div className="py-12 px-3 text-center text-gray-500 text-xs">
            No stories in this section.
          </div>
        )}
      </div>
    </section>
  );
}
