"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  Clock,
  Loader2,
  Newspaper,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import type { LiveOnlineNewsItem } from "@/app/api/online-news/live/route";
import type { LanguageFilter } from "@/components/LanguageSidebar";
import { formatRelativeTime } from "@/lib/data";
import type { NewsCategory } from "@/types/epaper";

interface LiveFeedPayload {
  source: "supabase" | "fallback";
  fetchedAt: string;
  latestDate: string | null;
  total: number;
  breakingHeadlines: Array<{
    id: string;
    headline: string;
    sourceName: string;
    category: string;
  }>;
  articles: LiveOnlineNewsItem[];
}

interface FlashNewsHubProps {
  languageFilter: LanguageFilter;
  category: NewsCategory;
  selectedDate: string;
  debouncedQuery: string;
  favorites: string[];
  onResetFilters: () => void;
}

const POLL_INTERVAL_MS = 60_000;

const CATEGORY_STYLES: Record<string, string> = {
  Politics: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900",
  Business: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900",
  Sports: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900",
  Cinema: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-900",
  Technology: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-900",
  Editorial: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900",
  National: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  World: "bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-900",
  Education: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-900",
  Health: "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-900",
  "Local News": "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-900",
};

export function FlashNewsHub({
  languageFilter,
  category,
  selectedDate,
  debouncedQuery,
  favorites,
  onResetFilters,
}: FlashNewsHubProps) {
  const [payload, setPayload] = useState<LiveFeedPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [breakingOnly, setBreakingOnly] = useState(false);
  const [activeArticle, setActiveArticle] = useState<LiveOnlineNewsItem | null>(null);

  const fetchLive = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const res = await fetch("/api/online-news/live?limit=200", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as LiveFeedPayload;
      setPayload(data);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchLive(false);
  }, [fetchLive]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      void fetchLive(false);
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [autoRefresh, fetchLive]);

  useEffect(() => {
    if (!activeArticle) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveArticle(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeArticle]);

  const filteredArticles = useMemo(() => {
    const items = payload?.articles ?? [];
    const normQuery = debouncedQuery.trim().toLowerCase();
    const normCat = category === "Tech" ? "Technology" : category;

    return items.filter((article) => {
      if (languageFilter === "Favorites" && !favorites.includes(article.sourceSlug)) {
        return false;
      }
      if (
        languageFilter !== "All" &&
        languageFilter !== "Favorites" &&
        article.language !== languageFilter
      ) {
        return false;
      }
      if (breakingOnly && !article.isBreaking) {
        return false;
      }
      if (normCat !== "All" && article.category.toLowerCase() !== normCat.toLowerCase()) {
        return false;
      }
      if (selectedDate !== "all" && article.editionDate !== selectedDate) {
        return false;
      }
      if (normQuery) {
        const hay = `${article.headline} ${article.summary} ${article.fullText} ${article.originalHeadline} ${article.sourceName} ${article.language} ${article.category}`.toLowerCase();
        if (!hay.includes(normQuery)) return false;
      }
      return true;
    });
  }, [payload, languageFilter, category, selectedDate, debouncedQuery, favorites, breakingOnly]);

  const breakingCount = useMemo(
    () => (payload?.articles ?? []).filter((a) => a.isBreaking).length,
    [payload]
  );

  const openById = (id: string) => {
    const match = payload?.articles.find((a) => a.id === id);
    if (match) setActiveArticle(match);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] py-20 text-sm text-[var(--ink-secondary)]">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-press)]" />
        <span>Loading live Flash News feed…</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Live Flash Control Bar & Breaking Ticker */}
      <section className="overflow-hidden rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ink-border)] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
              <Radio className="h-3 w-3 animate-pulse" />
              Flash News Live
            </span>
            <span className="text-xs text-[var(--ink-secondary)]">
              {payload?.source === "supabase" ? "Live Supabase Feed" : "Preview Feed"}
              {payload?.fetchedAt ? ` · Updated ${formatRelativeTime(payload.fetchedAt)}` : ""}
            </span>
            {debouncedQuery.trim() && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-press)]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-press)]">
                <Search className="h-3 w-3" />
                {filteredArticles.length} result{filteredArticles.length === 1 ? "" : "s"} for &ldquo;{debouncedQuery.trim()}&rdquo;
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBreakingOnly((v) => !v)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                breakingOnly
                  ? "border-rose-600 bg-rose-600 text-white"
                  : "border-[var(--ink-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Breaking ({breakingCount})
            </button>

            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              title={autoRefresh ? "Pause 60s auto-refresh" : "Resume 60s auto-refresh"}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
            >
              {autoRefresh ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Live 60s</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Paused</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void fetchLive(true)}
              disabled={refreshing}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        {/* Clickable Breaking Headlines Ticker */}
        {payload?.breakingHeadlines && payload.breakingHeadlines.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto bg-rose-50/70 px-4 py-2.5 dark:bg-rose-950/25">
            <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
              Breaking:
            </span>
            {payload.breakingHeadlines.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openById(item.id)}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3 py-1 text-xs font-medium text-rose-900 transition-colors hover:border-rose-400 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-slate-900 dark:text-rose-100 dark:hover:bg-rose-950"
              >
                <span className="max-w-[260px] truncate">{item.headline}</span>
                <span className="text-[10px] text-rose-600 dark:text-rose-300">
                  · {item.sourceName}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Articles Grid */}
      {filteredArticles.length > 0 ? (
        <section
          aria-label="Live Flash News feed"
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
        >
          {filteredArticles.map((article) => {
            const pillStyle =
              CATEGORY_STYLES[article.category] ?? CATEGORY_STYLES.National;
            return (
              <article
                key={article.id}
                onClick={() => setActiveArticle(article)}
                className="group flex cursor-pointer flex-col justify-between rounded-xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-4 transition-all hover:border-[var(--accent-press)]/60 hover:shadow-md"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {article.isBreaking && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                          Breaking
                        </span>
                      )}
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${pillStyle}`}
                      >
                        {article.category}
                      </span>
                      <span className="text-[11px] font-medium text-[var(--ink-secondary)]">
                        {article.language}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-secondary)]">
                      <Clock className="h-3 w-3" />
                      {article.readTimeMinutes}m
                    </span>
                  </div>

                  <h3 className="mt-3 font-editorial text-base font-bold leading-snug text-[var(--ink-primary)] group-hover:text-[var(--accent-press)]">
                    {article.headline}
                  </h3>

                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
                    {article.summary}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--ink-border)] pt-3 text-xs">
                  <span className="truncate font-medium text-[var(--ink-primary)]">
                    {article.sourceName}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--accent-press)]">
                    <BookOpen className="h-3.5 w-3.5" />
                    Read full
                  </span>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--ink-border)] bg-[var(--paper-surface)] py-16 text-center px-4">
          <Radio className="h-10 w-10 text-[var(--ink-secondary)]/60" />
          <h2 className="mt-3 font-editorial text-lg font-bold text-[var(--ink-primary)]">
            No live stories match this search
          </h2>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            {debouncedQuery.trim()
              ? `No stories found for "${debouncedQuery.trim()}" with the current filters.`
              : "Try turning off Breaking Only or switching categories/languages."}
          </p>
          <button
            type="button"
            onClick={() => {
              setBreakingOnly(false);
              onResetFilters();
            }}
            className="mt-4 rounded-lg bg-[#14202e] px-4 py-2 text-xs font-semibold text-[#f6f3ed] hover:bg-[#1e3a5f] dark:bg-[#5b93d6] dark:text-[#0f141b]"
          >
            Reset Search &amp; Filters
          </button>
        </div>
      )}

      {/* Full Article Reader Modal */}
      {activeArticle && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeArticle.headline}
          onClick={() => setActiveArticle(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                {activeArticle.isBreaking && (
                  <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    Breaking
                  </span>
                )}
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    CATEGORY_STYLES[activeArticle.category] ?? CATEGORY_STYLES.National
                  }`}
                >
                  {activeArticle.category}
                </span>
                <span className="text-xs text-[var(--ink-secondary)]">
                  {activeArticle.language} · {activeArticle.editionDate}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                aria-label="Close article"
                className="rounded-lg border border-[var(--ink-border)] p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--paper-subtle)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h2 className="mt-4 font-editorial text-2xl font-bold leading-snug text-[var(--ink-primary)]">
              {activeArticle.headline}
            </h2>

            {activeArticle.originalHeadline &&
              activeArticle.originalHeadline !== activeArticle.headline && (
                <p className="mt-2 text-xs italic text-[var(--ink-secondary)]">
                  Original headline: {activeArticle.originalHeadline}
                </p>
              )}

            <div className="mt-4 rounded-xl border border-[var(--ink-border)] bg-[var(--paper-bg)] p-4 text-sm leading-relaxed text-[var(--ink-primary)]">
              <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                Summary
              </div>
              {activeArticle.summary}
            </div>

            <div className="mt-4 whitespace-pre-line text-sm leading-7 text-[var(--ink-primary)]/90">
              {activeArticle.fullText}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ink-border)] pt-4">
              <Link
                href={`/paper/${activeArticle.sourceSlug}?tab=online`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-press)] hover:underline"
              >
                <Newspaper className="h-3.5 w-3.5" />
                Open {activeArticle.sourceName}
              </Link>
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                className="rounded-lg bg-[#14202e] px-4 py-2 text-xs font-semibold text-[#f6f3ed] hover:bg-[#1e3a5f] dark:bg-[#5b93d6] dark:text-[#0f141b]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
