"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  FileText,
  Lock,
  LogIn,
  Moon,
  RefreshCw,
  Rss,
  Star,
  Sun,
  UserPlus,
} from "lucide-react";
import { CategoryBar } from "@/components/CategoryBar";
import { FullPdfReader } from "@/components/FullPdfReader";
import { NewsArticleCard } from "@/components/NewsArticleCard";
import {
  EMPTY_MANIFEST,
  fetchManifest,
  formatFileSize,
  formatShortDate,
  getArticlesForPaper,
  getPaperBySlug,
  mergeCatalogWithManifest,
} from "@/lib/data";
import type { Manifest, NewsCategory, ViewMode } from "@/types/epaper";

const FAVORITES_STORAGE_KEY = "pressdesk_favorites";
const THEME_STORAGE_KEY = "pressdesk_theme";

function PaperDetailContent() {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const slug = params?.slug ?? "";

  const initialTab: ViewMode =
    searchParams.get("tab") === "online" ? "online" : "epaper";

  const [manifest, setManifest] = useState<Manifest>(EMPTY_MANIFEST);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [tab, setTab] = useState<ViewMode>(initialTab);
  const [category, setCategory] = useState<NewsCategory>("All");
  const [isDark, setIsDark] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<{ name: string; email: string } | null>(null);

  useEffect(() => {
    setTab(searchParams.get("tab") === "online" ? "online" : "epaper");
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then((data: { user?: { name: string; email: string } | null }) => {
        if (!active) return;
        setUser(data.user ?? null);
        setAuthChecked(true);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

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

  const toggleFavorite = () => {
    if (!slug) return;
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
  const paper = useMemo(() => getPaperBySlug(papers, slug), [papers, slug]);

  const articles = useMemo(() => {
    if (!paper) return [];
    return getArticlesForPaper(paper, category);
  }, [paper, category]);

  if (!paper) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--paper-bg)] px-4 text-center">
        <h1 className="font-editorial text-2xl font-bold text-[var(--ink-primary)]">
          Newspaper not found
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-secondary)]">
          We couldn’t find an edition matching <code>{slug}</code>.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#14202e] px-4 py-2 text-xs font-semibold text-[#f6f3ed]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Newsstand
        </Link>
      </div>
    );
  }

  const isFavorite = favorites.includes(paper.slug);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--paper-bg)]">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--ink-border)] bg-[var(--paper-surface)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1480px] items-center justify-between gap-3 px-4 py-3 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--ink-border)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)] shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Newsstand</span>
            </Link>

            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-editorial text-xs font-bold text-white"
                style={{ backgroundColor: paper.accentColor }}
                aria-hidden="true"
              >
                {paper.shortCode}
              </div>
              <div className="min-w-0 leading-tight">
                <h1 className="truncate font-editorial text-base font-bold text-[var(--ink-primary)] sm:text-lg">
                  {paper.name}
                </h1>
                <p className="truncate text-[11px] text-[var(--ink-secondary)]">
                  {paper.language} · {paper.cityFocus} · Est. {paper.foundedYear}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadManifestData()}
              disabled={isRefreshing}
              title="Refresh editions"
              aria-label="Refresh editions"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--ink-border)] bg-[var(--paper-surface)] text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
            >
              <RefreshCw
                className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
              />
            </button>

            <button
              type="button"
              onClick={toggleFavorite}
              aria-label={
                isFavorite ? "Remove from favorites" : "Add to favorites"
              }
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--ink-border)] bg-[var(--paper-surface)] text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
            >
              <Star
                className={`h-4 w-4 ${
                  isFavorite ? "fill-amber-500 text-amber-500" : ""
                }`}
              />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--ink-border)] bg-[var(--paper-surface)] text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-5 lg:px-6 space-y-5">
        {/* Paper Summary + Mode Tabs */}
        <section className="flex flex-col gap-4 rounded-xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-sm text-[var(--ink-secondary)]">{paper.tagline}</p>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--ink-secondary)]">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {formatShortDate(paper.latestDate)}
              </span>
              <span className="inline-flex items-center gap-1">
                <FileText className="h-3.5 w-3.5" />
                {paper.pageCount ?? paper.estimatedPages} pages
                {paper.fileSizeBytes
                  ? ` · ${formatFileSize(paper.fileSizeBytes)}`
                  : ""}
              </span>
              {paper.hasDownloadedPdf ? (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Live PDF Ready
                </span>
              ) : (
                <span className="rounded-full bg-[var(--paper-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                  Preview Mode
                </span>
              )}
            </div>
          </div>

          {/* Dedicated Dual Tabs */}
          <div
            className="grid grid-cols-2 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-subtle)] p-1 shrink-0"
            role="tablist"
            aria-label="Newspaper view tabs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "epaper"}
              onClick={() => setTab("epaper")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
                tab === "epaper"
                  ? "bg-[var(--paper-surface)] text-[var(--ink-primary)] shadow-sm"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Full ePaper Reader
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "online"}
              onClick={() => setTab("online")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
                tab === "online"
                  ? "bg-[var(--paper-surface)] text-[var(--ink-primary)] shadow-sm"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <Rss className="h-3.5 w-3.5" />
              Online News
            </button>
          </div>
        </section>

        {/* Active Tab Content (gated behind login) */}
        {!authChecked ? (
          <div className="flex items-center justify-center rounded-xl border border-[var(--ink-border)] bg-[var(--paper-surface)] py-20 text-sm text-[var(--ink-secondary)]">
            Checking your session…
          </div>
        ) : !user ? (
          <section className="mx-auto flex max-w-lg flex-col items-center rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] px-6 py-12 text-center shadow-sm">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#14202e]/8 text-[#14202e] dark:bg-[#5b93d6]/15 dark:text-[#5b93d6]">
              <Lock className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-editorial text-2xl font-bold text-[var(--ink-primary)]">
              Sign in to read {paper.name}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
              The newsstand preview is open to everyone. Sign in or create a free account
              to open the complete{" "}
              <strong>{paper.pageCount ?? paper.estimatedPages}-page PDF</strong> and
              categorized news from {paper.name}.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3 w-full">
              <Link
                href={`/login?next=${encodeURIComponent(`/paper/${paper.slug}?tab=${tab}`)}`}
                className="inline-flex h-11 flex-1 min-w-[140px] items-center justify-center gap-2 rounded-lg bg-[#14202e] px-5 text-sm font-semibold text-[#f6f3ed] hover:bg-[#1e3a5f] dark:bg-[#5b93d6] dark:text-[#0f141b]"
              >
                <LogIn className="h-4 w-4" />
                Sign in
              </Link>
              <Link
                href={`/login?mode=signup&next=${encodeURIComponent(`/paper/${paper.slug}?tab=${tab}`)}`}
                className="inline-flex h-11 flex-1 min-w-[140px] items-center justify-center gap-2 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
              >
                <UserPlus className="h-4 w-4" />
                Create account
              </Link>
            </div>
            <Link
              href="/"
              className="mt-5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:underline"
            >
              ← Back to Newsstand
            </Link>
          </section>
        ) : tab === "epaper" ? (
          <FullPdfReader paper={paper} />
        ) : (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-[var(--ink-border)]">
              <CategoryBar
                selected={category}
                onSelect={setCategory}
                stickyOffsetClass="top-0"
              />
            </div>

            {articles.length > 0 ? (
              <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {articles.map((article) => (
                  <NewsArticleCard key={article.id} article={article} compact />
                ))}
              </section>
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--ink-border)] bg-[var(--paper-surface)] py-12 text-center">
                <p className="text-sm font-medium text-[var(--ink-secondary)]">
                  No articles found in <strong>{category}</strong> for {paper.name}.
                </p>
                <button
                  type="button"
                  onClick={() => setCategory("All")}
                  className="mt-3 rounded-lg bg-[#14202e] px-3.5 py-1.5 text-xs font-semibold text-[#f6f3ed]"
                >
                  View all categories
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function PaperDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[var(--paper-bg)] text-sm text-[var(--ink-secondary)]">
          Loading edition…
        </div>
      }
    >
      <PaperDetailContent />
    </Suspense>
  );
}
