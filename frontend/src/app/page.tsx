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
import { Sidebar } from "@/components/workspace/Sidebar";
import { FeedList } from "@/components/workspace/FeedList";
import { GlobePanel } from "@/components/workspace/GlobePanel";
import { VideosPanel } from "@/components/workspace/VideosPanel";
import { AgentDrawer } from "@/components/workspace/AgentDrawer";
import { StatusBar } from "@/components/workspace/StatusBar";

export default function VisionWorkspace() {
  // Navigation & Workspace View State
  const [currentView, setCurrentView] = useState<WorkspaceView>("split");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);

  // Data States
  const [feeds, setFeeds] = useState<FeedItem[] | null>(null);
  const [feedsLoading, setFeedsLoading] = useState(true);
  const [earthquakes, setEarthquakes] = useState<EarthquakeEvent[]>([]);
  const [videos, setVideos] = useState<VideoItem[] | null>(null);
  const [videosLoading, setVideosLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filtering States
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null);
  const [minImportance, setMinImportance] = useState(0);

  // Cross-component prompt to trigger agent
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);

  // ---------------------------------------------------------------------------
  // Data Loading Pipelines
  // ---------------------------------------------------------------------------
  const loadFeeds = useCallback(async (refresh = false) => {
    if (!refresh) setFeedsLoading(true);

    try {
      const accumulated: FeedItem[] = [];
      await streamFeeds((incoming) => {
        accumulated.push(...incoming);
        setFeeds([...accumulated]);
        if (!refresh) {
          // Instant unblock as soon as cached batch arrives
          setFeedsLoading(false);
        }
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
      const data = await fetchEarthquakes();
      setEarthquakes(data);
    } catch (err) {
      console.error("Earthquake fetch error:", err);
      setEarthquakes([]);
    }
  }, []);

  const loadVideos = useCallback(async (refresh = false) => {
    if (!refresh) setVideosLoading(true);
    try {
      const data = await fetchVideos();
      setVideos(data);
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

  // ---------------------------------------------------------------------------
  // Keyboard Shortcuts (1, 2, 3, 4, C)
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger shortcuts if user is typing in an input / textarea
      const target = e.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable
      ) {
        return;
      }

      if (e.key === "1") setCurrentView("split");
      else if (e.key === "2") setCurrentView("feed");
      else if (e.key === "3") setCurrentView("globe");
      else if (e.key === "4") setCurrentView("videos");
      else if (e.key.toLowerCase() === "c") {
        e.preventDefault();
        setCopilotOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // ---------------------------------------------------------------------------
  // Filter Logic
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
        const text = `${item.title} ${item.summary ?? ""}`.toLowerCase();
        if (!text.includes(query)) return false;
      }
      return true;
    });
  }, [feeds, selectedCountry, minImportance, selectedCategory, searchQuery]);

  const criticalCount = useMemo(() => {
    if (!feeds) return 0;
    return feeds.filter((f) => (f.importance ?? 0) >= 5).length;
  }, [feeds]);

  // ---------------------------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------------------------
  const handleAskAgent = useCallback((item: FeedItem) => {
    const prompt = `Analyze and provide a strategic briefing on this news dispatch:\nTitle: "${item.title}"\nSource: ${item.source}\nLink: ${item.link}`;
    setPendingPrompt(prompt);
    setCopilotOpen(true);
  }, []);

  const handleResetFilters = useCallback(() => {
    setSearchQuery("");
    setSelectedCategory("");
    setSelectedCountry(null);
    setMinImportance(0);
  }, []);

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#070a11] text-slate-100 font-sans">
      {/* 1. Top Command Header */}
      <AppHeader
        currentView={currentView}
        onViewChange={setCurrentView}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        copilotOpen={copilotOpen}
        onToggleCopilot={() => setCopilotOpen(!copilotOpen)}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        totalArticles={feeds?.length ?? 0}
        criticalCount={criticalCount}
      />

      {/* 2. Middle Body: Sidebar + Main Workspace + Copilot Drawer */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* Left Sidebar */}
        <Sidebar
          feeds={feeds}
          earthquakes={earthquakes}
          selectedCategory={selectedCategory}
          onCategorySelect={setSelectedCategory}
          selectedCountry={selectedCountry}
          onCountrySelect={setSelectedCountry}
          minImportance={minImportance}
          onMinImportanceChange={setMinImportance}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        />

        {/* Center Workspace (Changes based on currentView) */}
        <main className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[#070a11]">
          {currentView === "split" && (
            <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden divide-y lg:divide-y-0 lg:divide-x divide-white/[0.06]">
              {/* Globe Section in Split View */}
              <div className="h-[42%] lg:h-full lg:w-[48%] relative shrink-0">
                <GlobePanel
                  feeds={filteredFeeds}
                  earthquakes={earthquakes}
                  selectedCountry={selectedCountry}
                  onCountrySelect={setSelectedCountry}
                  fullscreen={false}
                  onToggleFullscreen={() => setCurrentView("globe")}
                />
              </div>

              {/* Feed Stream in Split View */}
              <div className="flex-1 h-[58%] lg:h-full min-h-0 flex flex-col">
                <FeedList
                  feeds={filteredFeeds}
                  loading={feedsLoading}
                  onAskAgent={handleAskAgent}
                  onCountrySelect={setSelectedCountry}
                  selectedCountry={selectedCountry}
                  selectedCategory={selectedCategory}
                  minImportance={minImportance}
                  onResetFilters={handleResetFilters}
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
              onResetFilters={handleResetFilters}
            />
          )}

          {currentView === "globe" && (
            <div className="flex-1 w-full h-full relative">
              <GlobePanel
                feeds={filteredFeeds}
                earthquakes={earthquakes}
                selectedCountry={selectedCountry}
                onCountrySelect={setSelectedCountry}
                fullscreen={true}
                onToggleFullscreen={() => setCurrentView("split")}
              />
            </div>
          )}

          {currentView === "videos" && (
            <VideosPanel videos={videos} loading={videosLoading} />
          )}
        </main>

        {/* Right Copilot Drawer (Vision Agent) */}
        <AgentDrawer
          open={copilotOpen}
          onClose={() => setCopilotOpen(false)}
          pendingPrompt={pendingPrompt}
          onClearPendingPrompt={() => setPendingPrompt(null)}
        />
      </div>

      {/* 3. Bottom Status Bar */}
      <StatusBar
        articleCount={feeds?.length ?? 0}
        earthquakeCount={earthquakes.length}
        loading={feedsLoading}
        refreshing={refreshing}
      />
    </div>
  );
}
