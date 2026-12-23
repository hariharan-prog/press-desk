"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Activity, Loader2, Lock, LogIn, RefreshCw, Sparkles } from "lucide-react";
import { ClusterCompareModal } from "@/components/india-pulse/ClusterCompareModal";
import { MorningAudioBrief } from "@/components/india-pulse/MorningAudioBrief";
import { RegionalHeatmap } from "@/components/india-pulse/RegionalHeatmap";
import { StoryClustersGrid } from "@/components/india-pulse/StoryClustersGrid";
import {
  buildMorningBrief,
  buildRegionalHeatmap,
  buildStoryClusters,
  type StoryCluster,
} from "@/lib/indiaPulse";
import type { SmartNewsArticle } from "@/lib/smartNewsFeed";

interface PulseFeedResponse {
  source?: string;
  latestEditionDate?: string | null;
  totalPapers?: number;
  articles?: SmartNewsArticle[];
}

export function IndiaPulseView() {
  const [articles, setArticles] = useState<SmartNewsArticle[]>([]);
  const [editionDate, setEditionDate] = useState<string | null>(null);
  const [paperCount, setPaperCount] = useState<number>(0);
  const [sourceLabel, setSourceLabel] = useState<string>("loading");
  const [requiresAuth, setRequiresAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedCluster, setSelectedCluster] = useState<StoryCluster | null>(null);

  const loadPulseFeed = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await fetch("/api/smart-news/feed?personalized=false", {
        cache: "no-store",
      });

      if (res.status === 401) {
        // Fallback: try public static snapshot if present, else prompt sign-in
        const fallbackRes = await fetch("/data/smart-news-feed.json", {
          cache: "no-store",
        });
        if (fallbackRes.ok) {
          const fallbackJson = (await fallbackRes.json()) as PulseFeedResponse;
          if (Array.isArray(fallbackJson.articles) && fallbackJson.articles.length > 0) {
            setArticles(fallbackJson.articles);
            setEditionDate(fallbackJson.articles[0]?.editionDate ?? null);
            setPaperCount(
              fallbackJson.totalPapers ??
                new Set(fallbackJson.articles.map((a) => a.paperSlug)).size
            );
            setSourceLabel("snapshot");
            setRequiresAuth(false);
            return;
          }
        }
        setRequiresAuth(true);
        setArticles([]);
        return;
      }

      if (!res.ok) {
        setArticles([]);
        setSourceLabel("empty");
        return;
      }

      const data = (await res.json()) as PulseFeedResponse;
      const list = Array.isArray(data.articles) ? data.articles : [];
      setArticles(list);
      setEditionDate(data.latestEditionDate ?? list[0]?.editionDate ?? null);
      setPaperCount(
        data.totalPapers ?? new Set(list.map((a) => a.paperSlug)).size
      );
      setSourceLabel(data.source ?? "supabase");
      setRequiresAuth(false);
    } catch {
      setArticles([]);
      setSourceLabel("empty");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadPulseFeed(false);
  }, [loadPulseFeed]);

  const clusters = useMemo(() => buildStoryClusters(articles), [articles]);
  const briefBullets = useMemo(() => buildMorningBrief(clusters, 5), [clusters]);
  const heatmapRows = useMemo(() => buildRegionalHeatmap(articles), [articles]);

  const handleSelectClusterById = useCallback(
    (clusterId: string) => {
      const match = clusters.find((c) => c.id === clusterId);
      if (match) setSelectedCluster(match);
    },
    [clusters]
  );

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] py-20 text-sm text-[var(--ink-secondary)]">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-press)]" />
        <span>Computing India Pulse clusters &amp; regional heatmap…</span>
      </div>
    );
  }

  if (requiresAuth) {
    return (
      <section className="mx-auto flex max-w-lg flex-col items-center rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] px-6 py-12 text-center shadow-sm">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#14202e]/8 text-[#14202e] dark:bg-[#5b93d6]/15 dark:text-[#5b93d6]">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="mt-4 font-editorial text-2xl font-bold text-[var(--ink-primary)]">
          Sign in to view India Pulse
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
          India Pulse analyzes today&apos;s translated regional editions to generate your
          audio brief, Page 1 heatmap, and cross-language story clusters.
        </p>
        <Link
          href="/login?next=/"
          className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#14202e] px-6 text-sm font-semibold text-[#f6f3ed] hover:bg-[#1e3a5f] dark:bg-[#5b93d6] dark:text-[#0f141b]"
        >
          <LogIn className="h-4 w-4" />
          Sign in
        </Link>
      </section>
    );
  }

  if (articles.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--ink-border)] bg-[var(--paper-surface)] py-16 text-center px-4">
        <Activity className="h-10 w-10 text-[var(--ink-secondary)]/60" />
        <h2 className="mt-3 font-editorial text-lg font-bold text-[var(--ink-primary)]">
          No Pulse data available yet
        </h2>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Once today&apos;s regional papers finish syncing to Smart News, India Pulse will populate automatically.
        </p>
        <button
          type="button"
          onClick={() => void loadPulseFeed(true)}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#14202e] px-4 py-2 text-xs font-semibold text-[#f6f3ed] hover:bg-[#1e3a5f] dark:bg-[#5b93d6] dark:text-[#0f141b]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Compact Pulse Stats Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--ink-border)] bg-[var(--paper-surface)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200">
            <Sparkles className="h-3 w-3" />
            100% Client-Side Analysis
          </span>
          <span className="text-[var(--ink-secondary)]">
            <strong className="text-[var(--ink-primary)]">{paperCount}</strong> papers ·{" "}
            <strong className="text-[var(--ink-primary)]">{articles.length}</strong> stories ·{" "}
            <strong className="text-[var(--ink-primary)]">{clusters.length}</strong> clusters
            {editionDate ? ` · ${editionDate}` : ""}
            {sourceLabel === "preview" ? " (preview)" : ""}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void loadPulseFeed(true)}
          disabled={refreshing}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* 1. 2-Min Audio Morning Brief */}
      <MorningAudioBrief
        bullets={briefBullets}
        editionDate={editionDate}
        onSelectCluster={handleSelectClusterById}
      />

      {/* 2. Regional Front-Page Priority Heatmap */}
      <RegionalHeatmap rows={heatmapRows} />

      {/* 3. Cross-Language Story Clusters */}
      <StoryClustersGrid
        clusters={clusters}
        onCompare={(cluster) => setSelectedCluster(cluster)}
      />

      {/* Side-by-Side Comparison Modal */}
      <ClusterCompareModal
        cluster={selectedCluster}
        onClose={() => setSelectedCluster(null)}
      />
    </div>
  );
}
