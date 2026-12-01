"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import type {
  FeedItem,
  EarthquakeEvent,
  VideoItem,
  WorkspaceView,
} from "@/lib/vision/types";
import { streamFeeds, fetchEarthquakes, fetchVideos } from "@/lib/vision/api";
import { AppHeader } from "@/components/workspace/AppHeader";
import { AppRail } from "@/components/workspace/AppRail";
import { Sidebar } from "@/components/workspace/Sidebar";
import { FeedList } from "@/components/workspace/FeedList";
import {
  GlobePanel,
  type GlobePanelHandle,
} from "@/components/workspace/GlobePanel";
import { VideosPanel } from "@/components/workspace/VideosPanel";
import { AgentDrawer } from "@/components/workspace/AgentDrawer";
import { CommandPalette } from "@/components/workspace/CommandPalette";
import { StatusBar } from "@/components/workspace/StatusBar";

export default function VisionWorkspace() {
  // Workspace Navigation & Overlay States
  const [currentView, setCurrentView] = useState<WorkspaceView>("split");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  // Data States
  const [feeds, setFeeds] = useState<FeedItem[] | null>(null);
  const [feedsLoading, setFeedsLoading] = useState(true);
  const [earthquakes, setEarthquakes] = useState<EarthquakeEvent[]>([]);
  const [videos, setVideos] = useState<VideoItem[] | null>(null);
  const [videosLoading, setVideosLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filter States
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null);
  const [minImportance, setMinImportance] = useState(0);

  // Copilot Prompt Bridge & Globe Handle
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const globeRef = useRef<GlobePanelHandle | null>(null);
  const pendingQuakeFocusRef = useRef<EarthquakeEvent | null>(null);

  // ---------------------------------------------------------------------------
  // Data Ingestion
  // ---------------------------------------------------------------------------
  const loadFeeds = useCallback(async (refresh = false) => {
    if (!refresh) setFeedsLoading(true);
    try {
      const accumulated: FeedItem[] = [];
      await streamFeeds((incoming) => {
        accumulated.push(...incoming);
        setFeeds([...accumulated]);
        if (!refresh) setFeedsLoading(false);
      });
      setFeeds([...accumulated]);
    } catch (err) {
      console.error("Feeds stream error:", err);
      if (!refresh) setFeeds([]);
    } finally {
      setFeedsLoading(false);
    }
  }, []);

  const loadEarthquakes = useCallback(async () => {
    try {
      setEarthquakes(await fetchEarthquakes());
    } catch (err) {
      console.error("Earthquake fetch error:", err);
      setEarthquakes([]);
    }
  }, []);

  const loadVideos = useCallback(async (refresh = false) => {
    if (!refresh) setVideosLoading(true);
    try {
      setVideos(await fetchVideos());
    } catch (err) {
      console.error("Videos fetch error:", err);
      setVideos([]);
    } finally {
      setVideosLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFeeds();
    loadEarthquakes();
    loadVideos();
  }, [loadFeeds, loadEarthquakes, loadVideos]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        loadFeeds(true),
        loadEarthquakes(),
        loadVideos(true),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [loadFeeds, loadEarthquakes, loadVideos]);

  // Execute queued earthquake focus when switching back to a globe view
  useEffect(() => {
    if (
      (currentView === "split" || currentView === "globe") &&
      pendingQuakeFocusRef.current
    ) {
      const eq = pendingQuakeFocusRef.current;
      pendingQuakeFocusRef.current = null;
      const timer = setTimeout(() => {
        globeRef.current?.focusEarthquake(eq);
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [currentView]);

  // ---------------------------------------------------------------------------
  // Global Keyboard Shortcuts (⌘K / Ctrl+K, 1-5, F, C)
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }

      const target = e.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable ||
        commandOpen
      ) {
        return;
      }

      if (e.key === "1") setCurrentView("split");
      else if (e.key === "2") setCurrentView("feed");
      else if (e.key === "3") setCurrentView("globe");
      else if (e.key === "4") setCurrentView("videos");
      else if (e.key === "5") setCurrentView("analyst");
      else if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        setFiltersOpen((prev) => !prev);
      } else if (e.key.toLowerCase() === "c") {
        e.preventDefault();
        setCopilotOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [commandOpen]);

  // ---------------------------------------------------------------------------
  // Derived Filtered Signal Stream
  // ---------------------------------------------------------------------------
  const filteredFeeds = useMemo(() => {
    if (!feeds) return null;
    const query = searchQuery.trim().toLowerCase();

    return feeds.filter((item) => {
      if (selectedCountry && !item.country?.includes(selectedCountry)) {
        return false;
      }
      if (minImportance > 0 && (item.importance ?? 0) < minImportance) {
        return false;
      }
      if (
        selectedCategory &&
        (item.category || "Uncategorized") !== selectedCategory
      ) {
        return false;
      }
      if (query) {
        const text =
          `${item.title} ${item.summary ?? ""} ${item.source ?? ""}`.toLowerCase();
        if (!text.includes(query)) return false;
      }
      return true;
    });
  }, [feeds, selectedCountry, minImportance, selectedCategory, searchQuery]);

  const criticalCount = useMemo(() => {
    if (!feeds) return 0;
    return feeds.filter((f) => (f.importance ?? 0) >= 5).length;
  }, [feeds]);

  const activeFilterCount =
    (selectedCategory ? 1 : 0) +
    (selectedCountry ? 1 : 0) +
    (minImportance > 0 ? 1 : 0);

  // ---------------------------------------------------------------------------
  // Action Handlers
  // ---------------------------------------------------------------------------
  const handleAskPrompt = useCallback(
    (prompt: string) => {
      setPendingPrompt(prompt);
      if (currentView !== "analyst") {
        setCopilotOpen(true);
      }
    },
    [currentView]
  );

  const handleAskAgent = useCallback(
    (item: FeedItem) => {
      handleAskPrompt(
        `Analyze and provide a strategic briefing on this dispatch:\nTitle: "${item.title}"\nSource: ${item.source}\nLink: ${item.link}`
      );
    },
    [handleAskPrompt]
  );

  const handleResetFilters = useCallback(() => {
    setSearchQuery("");
    setSelectedCategory("");
    setSelectedCountry(null);
    setMinImportance(0);
  }, []);

  const handleFocusEarthquake = useCallback(
    (eq: EarthquakeEvent) => {
      if (currentView !== "split" && currentView !== "globe") {
        pendingQuakeFocusRef.current = eq;
        setCurrentView("globe");
      } else {
        globeRef.current?.focusEarthquake(eq);
      }
    },
    [currentView]
  );

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#04060b] text-slate-100 font-sans pb-14 md:pb-0">
      {/* 1. Top Precision Command Bar */}
      <AppHeader
        currentView={currentView}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onOpenCommandPalette={() => setCommandOpen(true)}
        copilotOpen={copilotOpen}
        onToggleCopilot={() => setCopilotOpen((prev) => !prev)}
        filtersOpen={filtersOpen}
        onToggleFilters={() => setFiltersOpen((prev) => !prev)}
        activeFilterCount={activeFilterCount}
        minImportance={minImportance}
        onMinImportanceChange={setMinImportance}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        criticalCount={criticalCount}
      />

      {/* 2. Body: Precision App Rail + Spatial Workspace + Persistent Copilot */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        <AppRail
          currentView={currentView}
          onViewChange={setCurrentView}
          filtersOpen={filtersOpen}
          onToggleFilters={() => setFiltersOpen((prev) => !prev)}
          activeFilterCount={activeFilterCount}
          copilotOpen={copilotOpen}
          onToggleCopilot={() => setCopilotOpen((prev) => !prev)}
        />

        {/* Slide-Over Glass Signal Filter Matrix */}
        <Sidebar
          open={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          feeds={feeds}
          earthquakes={earthquakes}
          selectedCategory={selectedCategory}
          onCategorySelect={setSelectedCategory}
          selectedCountry={selectedCountry}
          onCountrySelect={setSelectedCountry}
          minImportance={minImportance}
          onMinImportanceChange={setMinImportance}
          onFocusEarthquake={handleFocusEarthquake}
        />

        {/* Center Spatial Stage */}
        {currentView !== "analyst" && (
          <main className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[#04060b]">
            {currentView === "split" && (
              <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden divide-y lg:divide-y-0 lg:divide-x divide-white/[0.06]">
                {/* Primary Spatial Globe Stage */}
                <div className="h-[44%] lg:h-full lg:flex-1 relative min-w-0">
                  <GlobePanel
                    ref={globeRef}
                    feeds={filteredFeeds}
                    earthquakes={earthquakes}
                    selectedCountry={selectedCountry}
                    onCountrySelect={setSelectedCountry}
                    onAskPrompt={handleAskPrompt}
                    fullscreen={false}
                    onToggleFullscreen={() => setCurrentView("globe")}
                  />
                </div>

                {/* Docked Right Signal Wire */}
                <div className="h-[56%] lg:h-full lg:w-[440px] xl:w-[480px] min-h-0 flex flex-col shrink-0">
                  <FeedList
                    feeds={filteredFeeds}
                    loading={feedsLoading}
                    onAskAgent={handleAskAgent}
                    onCountrySelect={setSelectedCountry}
                    selectedCountry={selectedCountry}
                    selectedCategory={selectedCategory}
                    minImportance={minImportance}
                    onMinImportanceChange={setMinImportance}
                    onResetFilters={handleResetFilters}
                    mode="dock"
                  />
                </div>
              </div>
            )}

            {currentView === "feed" && (
              <FeedList
                feeds={filteredFeeds}
                loading={feedsLoading}
                onAskAgent={handleAskAgent}
                onCountrySelect={setSelectedCountry}
                selectedCountry={selectedCountry}
                selectedCategory={selectedCategory}
                minImportance={minImportance}
                onMinImportanceChange={setMinImportance}
                onResetFilters={handleResetFilters}
                mode="editorial"
              />
            )}

            {currentView === "globe" && (
              <div className="flex-1 w-full h-full relative">
                <GlobePanel
                  ref={globeRef}
                  feeds={filteredFeeds}
                  earthquakes={earthquakes}
                  selectedCountry={selectedCountry}
                  onCountrySelect={setSelectedCountry}
                  onAskPrompt={handleAskPrompt}
                  fullscreen={true}
                  onToggleFullscreen={() => setCurrentView("split")}
                />
              </div>
            )}

            {currentView === "videos" && (
              <VideosPanel
                videos={videos}
                loading={videosLoading}
                onAskPrompt={handleAskPrompt}
              />
            )}
          </main>
        )}

        {/* Persistent Copilot / Full Analyst Studio Instance */}
        <AgentDrawer
          open={currentView === "analyst" || copilotOpen}
          variant={currentView === "analyst" ? "studio" : "drawer"}
          onClose={() => setCopilotOpen(false)}
          onOpenStudio={() => {
            setCopilotOpen(false);
            setCurrentView("analyst");
          }}
          pendingPrompt={pendingPrompt}
          onClearPendingPrompt={() => setPendingPrompt(null)}
        />
      </div>

      {/* 3. Precision Telemetry Bar */}
      <StatusBar
        articleCount={feeds?.length ?? 0}
        filteredCount={filteredFeeds?.length ?? 0}
        earthquakeCount={earthquakes.length}
        loading={feedsLoading}
        refreshing={refreshing}
      />

      {/* 4. ⌘K Command Palette Overlay */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        feeds={feeds}
        earthquakes={earthquakes}
        onViewChange={setCurrentView}
        onCountrySelect={setSelectedCountry}
        onCategorySelect={setSelectedCategory}
        onFocusEarthquake={handleFocusEarthquake}
        onMinImportanceChange={setMinImportance}
        onResetFilters={handleResetFilters}
        onAskCopilot={handleAskPrompt}
      />
    </div>
  );
}
