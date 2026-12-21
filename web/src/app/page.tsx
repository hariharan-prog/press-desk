"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FileCheck2, Lock, LogIn, Newspaper, Rss, Sparkles, UserPlus } from "lucide-react";
import { CategoryBar } from "@/components/CategoryBar";
import {
  LanguageSidebar,
  type LanguageFilter,
} from "@/components/LanguageSidebar";
import { Navbar } from "@/components/Navbar";
import { NewsArticleCard } from "@/components/NewsArticleCard";
import { NewspaperCard } from "@/components/NewspaperCard";
import { ALL_LANGUAGES, MOCK_ARTICLES, MOCK_NEWSPAPERS } from "@/data/mockNews";
import {
  EMPTY_MANIFEST,
  fetchManifest,
  formatShortDate,
  getAvailableDates,
  getLanguageCounts,
  mergeCatalogWithManifest,
} from "@/lib/data";
import type { Manifest, NewsCategory, ViewMode } from "@/types/epaper";

const FAVORITES_STORAGE_KEY = "pressdesk_favorites";
const THEME_STORAGE_KEY = "pressdesk_theme";

export default function NewsstandDashboardPage() {
  const [manifest, setManifest] = useState<Manifest>(EMPTY_MANIFEST);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [mode, setMode] = useState<ViewMode>("epaper");
  const [languageFilter, setLanguageFilter] = useState<LanguageFilter>("All");
  const [category, setCategory] = useState<NewsCategory>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDate, setSelectedDate] = useState("all");

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [isDark, setIsDark] = useState(false);
  const [user, setUser] = useState<{ name: string; email: string } | null>(null);

  // Sync theme state from DOM & check session
  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
    try {
      const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setFavorites(parsed.filter((v): v is string => typeof v === "string"));
        }
      }
    } catch {
      // Ignore storage errors
    }

    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then((data: { user?: { name: string; email: string } | null }) => {
        if (active) setUser(data.user ?? null);
      })
      .catch(() => {
        if (active) setUser(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadManifestData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const next = await fetchManifest();
      setManifest(next);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadManifestData();
  }, [loadManifestData]);

  const toggleTheme = () => {
    setIsDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const toggleFavorite = (slug: string) => {
    setFavorites((prev) => {
      const next = prev.includes(slug)
        ? prev.filter((item) => item !== slug)
        : [...prev, slug];
      try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const papers = useMemo(
    () => mergeCatalogWithManifest(manifest),
    [manifest]
  );

  const languageCounts = useMemo(() => getLanguageCounts(papers), [papers]);
  const availableDates = useMemo(
    () => getAvailableDates(manifest, papers),
    [manifest, papers]
  );
  const liveCount = useMemo(
    () => papers.filter((p) => p.hasDownloadedPdf).length,
    [papers]
  );

  const query = searchQuery.trim().toLowerCase();

  const filteredPapers = useMemo(() => {
    return papers.filter((paper) => {
      if (languageFilter === "Favorites" && !favorites.includes(paper.slug)) {
        return false;
      }
      if (
        languageFilter !== "All" &&
        languageFilter !== "Favorites" &&
        paper.language !== languageFilter
      ) {
        return false;
      }
      if (category !== "All" && !paper.categories.includes(category)) {
        return false;
      }
      if (
        selectedDate !== "all" &&
        paper.latestDate !== selectedDate &&
        !paper.editions.some((e) => e.date === selectedDate)
      ) {
        return false;
      }
      if (query) {
        const hay = `${paper.name} ${paper.language} ${paper.cityFocus} ${paper.tagline}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [papers, languageFilter, category, selectedDate, query, favorites]);

  const filteredArticles = useMemo(() => {
    return MOCK_ARTICLES.filter((article) => {
      if (languageFilter === "Favorites" && !favorites.includes(article.paperSlug)) {
        return false;
      }
      if (
        languageFilter !== "All" &&
        languageFilter !== "Favorites" &&
        article.language !== languageFilter
      ) {
        return false;
      }
      if (category !== "All" && article.category !== category) {
        return false;
      }
      if (selectedDate !== "all" && article.editionDate !== selectedDate) {
        return false;
      }
      if (query) {
        const hay = `${article.title} ${article.summary} ${article.paperName} ${article.language} ${article.category} ${article.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [languageFilter, category, selectedDate, query, favorites]);

  const leadArticles = filteredArticles.filter((a) => a.isLead);
  const regularArticles = filteredArticles.filter((a) => !a.isLead);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--paper-bg)]">
      <Navbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedDate={selectedDate}
        availableDates={availableDates}
        onDateChange={setSelectedDate}
        mode={mode}
        onModeChange={setMode}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
        onRefreshManifest={() => void loadManifestData()}
        isRefreshing={isRefreshing}
        liveCount={liveCount}
        totalPapers={MOCK_NEWSPAPERS.length}
      />

      <div className="mx-auto flex w-full max-w-[1600px] flex-1">
        <LanguageSidebar
          selected={languageFilter}
          onSelect={setLanguageFilter}
          languageCounts={languageCounts}
          totalCount={papers.length}
          favoritesCount={favorites.length}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <main className="flex-1 min-w-0">
          <CategoryBar
            selected={category}
            onSelect={setCategory}
            stickyOffsetClass="top-[109px] md:top-[61px]"
          />

          <div className="p-4 lg:p-6 space-y-6">
            {/* Editorial Masthead Banner */}
            <section className="rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-5 shadow-xs">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--paper-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-secondary)]">
                    <Sparkles className="h-3 w-3 text-[var(--accent-vermilion)]" />
                    {mode === "epaper"
                      ? "Complete Daily ePaper PDF Mode"
                      : "Categorized Online News Mode"}
                  </div>
                  <h1 className="mt-2 font-editorial text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
                    {languageFilter === "All"
                      ? "Indian Regional Newsstand"
                      : languageFilter === "Favorites"
                      ? "Your Favorite Newspapers"
                      : `${languageFilter} Newspapers`}
                  </h1>
                  <p className="mt-1 max-w-2xl text-sm text-[var(--ink-secondary)]">
                    {mode === "epaper"
                      ? `Explore ${filteredPapers.length} print editions across ${ALL_LANGUAGES.length} languages. Open any card to read the complete PDF inside the app or switch to categorized articles.`
                      : `Showing ${filteredArticles.length} curated stories${
                          category !== "All" ? ` in ${category}` : ""
                        } across India’s leading regional newsrooms.`}
                  </p>
                </div>

                {/* Live Manifest Stats */}
                <div className="grid grid-cols-3 gap-2.5 sm:flex sm:items-center">
                  <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-3 py-2 text-center sm:text-left">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                      Catalog
                    </div>
                    <div className="font-editorial text-lg font-bold text-[var(--ink-primary)]">
                      {papers.length}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-3 py-2 text-center sm:text-left">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                      Live PDFs
                    </div>
                    <div className="flex items-center justify-center gap-1 font-editorial text-lg font-bold text-emerald-600 dark:text-emerald-400 sm:justify-start">
                      <FileCheck2 className="h-4 w-4" />
                      {manifest.totalEditions}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-3 py-2 text-center sm:text-left">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                      Latest
                    </div>
                    <div className="text-xs font-bold text-[var(--ink-primary)] mt-1">
                      {availableDates[0] ? formatShortDate(availableDates[0]) : "Today"}
                    </div>
                  </div>
                </div>
              </div>

              {manifest.totalEditions === 0 && mode === "epaper" && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-[var(--ink-border)] bg-[var(--paper-bg)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)]">
                  <span>
                    Showing preview catalog because{" "}
                    <code className="font-mono text-[var(--ink-primary)]">
                      web/public/data/manifest.json
                    </code>{" "}
                    has 0 downloaded PDFs yet.
                  </span>
                  <code className="rounded bg-[#14202e] px-2.5 py-1 font-mono text-[11px] text-[#f6f3ed]">
                    python bot/main.py
                  </code>
                </div>
              )}
            </section>

            {/* Primary Content Area */}
            {mode === "epaper" ? (
              filteredPapers.length > 0 ? (
                <section
                  aria-label="Newspaper editions"
                  className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
                >
                  {filteredPapers.map((paper) => (
                    <NewspaperCard
                      key={paper.slug}
                      paper={paper}
                      isFavorite={favorites.includes(paper.slug)}
                      onToggleFavorite={toggleFavorite}
                    />
                  ))}
                </section>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--ink-border)] bg-[var(--paper-surface)] py-16 text-center px-4">
                  <Newspaper className="h-10 w-10 text-[var(--ink-secondary)]/60" />
                  <h2 className="mt-3 font-editorial text-lg font-bold text-[var(--ink-primary)]">
                    No matching newspapers found
                  </h2>
                  <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                    {languageFilter === "Favorites" && favorites.length === 0
                      ? "Star any newspaper card to pin it to your Favorites list."
                      : "Try clearing your search or switching language/category filters."}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLanguageFilter("All");
                      setCategory("All");
                      setSearchQuery("");
                      setSelectedDate("all");
                    }}
                    className="mt-4 rounded-lg bg-[#14202e] px-4 py-2 text-xs font-semibold text-[#f6f3ed] hover:bg-[#1e3a5f] dark:bg-[#5b93d6] dark:text-[#0f141b]"
                  >
                    Reset all filters
                  </button>
                </div>
              )
            ) : !user ? (
              <section className="mx-auto flex max-w-lg flex-col items-center rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] px-6 py-12 text-center shadow-sm">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#14202e]/8 text-[#14202e] dark:bg-[#5b93d6]/15 dark:text-[#5b93d6]">
                  <Lock className="h-6 w-6" />
                </div>
                <h2 className="mt-4 font-editorial text-2xl font-bold text-[var(--ink-primary)]">
                  Sign in to read Online News
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
                  Browse the newsstand showcase anytime, and sign in or create an account
                  to read full categorized stories and daily ePaper PDFs.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3 w-full">
                  <Link
                    href="/login?next=/"
                    className="inline-flex h-11 flex-1 min-w-[140px] items-center justify-center gap-2 rounded-lg bg-[#14202e] px-5 text-sm font-semibold text-[#f6f3ed] hover:bg-[#1e3a5f] dark:bg-[#5b93d6] dark:text-[#0f141b]"
                  >
                    <LogIn className="h-4 w-4" />
                    Sign in
                  </Link>
                  <Link
                    href="/login?mode=signup&next=/"
                    className="inline-flex h-11 flex-1 min-w-[140px] items-center justify-center gap-2 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
                  >
                    <UserPlus className="h-4 w-4" />
                    Create account
                  </Link>
                </div>
              </section>
            ) : filteredArticles.length > 0 ? (
              <div className="space-y-6">
                {leadArticles.length > 0 && (
                  <section aria-label="Lead stories" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {leadArticles.map((article) => (
                      <NewsArticleCard key={article.id} article={article} />
                    ))}
                  </section>
                )}

                {regularArticles.length > 0 && (
                  <section
                    aria-label="Categorized news feed"
                    className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
                  >
                    {regularArticles.map((article) => (
                      <NewsArticleCard key={article.id} article={article} compact />
                    ))}
                  </section>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--ink-border)] bg-[var(--paper-surface)] py-16 text-center px-4">
                <Rss className="h-10 w-10 text-[var(--ink-secondary)]/60" />
                <h2 className="mt-3 font-editorial text-lg font-bold text-[var(--ink-primary)]">
                  No stories match this filter
                </h2>
                <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                  Select another category or language to browse curated articles.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setLanguageFilter("All");
                    setCategory("All");
                    setSearchQuery("");
                    setSelectedDate("all");
                  }}
                  className="mt-4 rounded-lg bg-[#14202e] px-4 py-2 text-xs font-semibold text-[#f6f3ed] hover:bg-[#1e3a5f] dark:bg-[#5b93d6] dark:text-[#0f141b]"
                >
                  Show all stories
                </button>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
