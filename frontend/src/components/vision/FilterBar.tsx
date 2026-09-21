"use client";

import { Search, X } from "lucide-react";
import { soundFx } from "@/lib/vision/sound";

interface FilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  selectedCountry: string | null;
  onCountryClear: () => void;
  minImportance: number;
  onMinImportanceChange: (value: number) => void;
  categoryFilter: string;
  onCategoryFilterChange: (value: string) => void;
  categories: string[];
  resultCount: number;
  totalCount: number;
}

const IMPORTANCE_OPTIONS = [
  { value: 0, label: "All Importance Levels" },
  { value: 1, label: "Minor+" },
  { value: 2, label: "Notable+" },
  { value: 3, label: "National+" },
  { value: 4, label: "Major+" },
  { value: 5, label: "Critical Only" },
];

export function FilterBar({
  search,
  onSearchChange,
  selectedCountry,
  onCountryClear,
  minImportance,
  onMinImportanceChange,
  categoryFilter,
  onCategoryFilterChange,
  categories,
  resultCount,
  totalCount,
}: FilterBarProps) {
  const hasFilters =
    search.trim() !== "" ||
    selectedCountry !== null ||
    minImportance > 0 ||
    categoryFilter !== "";

  const handleClearAll = () => {
    soundFx.playClick();
    onSearchChange("");
    onCountryClear();
    onMinImportanceChange(0);
    onCategoryFilterChange("");
  };

  return (
    <div className="flex flex-wrap items-center gap-3 mb-5 p-3 rounded-xl bg-gray-900/80 border border-white/10">
      {/* Search Input Box */}
      <div className="relative flex-1 min-w-[200px] max-w-[340px]">
        <label className="sr-only">Search stories</label>
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search headlines or summaries..."
          className="w-full py-1.5 px-3 pl-9 rounded-lg bg-gray-950 border border-white/10 text-gray-100 text-xs placeholder:text-gray-500 outline-none focus:border-emerald-500/50 transition-colors"
        />
        {search && (
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onSearchChange("");
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Category Dropdown */}
      <div className="min-w-[140px]">
        <label className="sr-only">Filter by category</label>
        <select
          value={categoryFilter}
          onChange={(e) => {
            soundFx.playClick();
            onCategoryFilterChange(e.target.value);
          }}
          className="w-full py-1.5 px-2.5 rounded-lg bg-gray-950 border border-white/10 text-gray-200 text-xs outline-none focus:border-emerald-500/50 cursor-pointer"
        >
          <option value="">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Importance Dropdown */}
      <div className="min-w-[150px]">
        <label className="sr-only">Minimum importance</label>
        <select
          value={minImportance}
          onChange={(e) => {
            soundFx.playClick();
            onMinImportanceChange(Number(e.target.value));
          }}
          className="w-full py-1.5 px-2.5 rounded-lg bg-gray-950 border border-white/10 text-gray-200 text-xs outline-none focus:border-emerald-500/50 cursor-pointer"
        >
          {IMPORTANCE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Selected Country Badge */}
      {selectedCountry && (
        <button
          type="button"
          onClick={() => {
            soundFx.playClick();
            onCountryClear();
          }}
          className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs font-medium cursor-pointer hover:bg-emerald-500/20 transition-colors"
        >
          <span>Country: {selectedCountry}</span>
          <X className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Clear Filters Button */}
      {hasFilters && (
        <button
          type="button"
          onClick={handleClearAll}
          className="py-1 px-2.5 rounded-md text-xs text-gray-400 hover:text-white border border-white/10 bg-gray-950 hover:bg-gray-800 transition-colors cursor-pointer"
        >
          Reset Filters
        </button>
      )}

      {/* Results Count */}
      <span className="text-xs text-gray-400 ml-auto shrink-0 font-medium">
        {resultCount === totalCount ? (
          <span>{totalCount} Stories</span>
        ) : (
          <span>
            {resultCount} of {totalCount} Stories
          </span>
        )}
      </span>
    </div>
  );
}
