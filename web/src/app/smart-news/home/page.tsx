"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  FileText,
  Keyboard,
  Loader2,
  Mail,
  Moon,
  Newspaper,
  Scissors,
  Search,
  Settings2,
  Sparkles,
  Star,
  Sun,
  X,
} from "lucide-react";
import { FeaturedStoryCard } from "@/components/FeaturedStoryCard";
import { KeywordWatchlist } from "@/components/KeywordWatchlist";
import { LocalScrapbook } from "@/components/LocalScrapbook";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { ArticleGridSkeleton, HeroGridSkeleton } from "@/components/NewsSkeletons";
import { ReadingStreakBar } from "@/components/ReadingStreakBar";
import { useKeywordWatchlist } from "@/hooks/useKeywordWatchlist";
import { useLocalScrapbook } from "@/hooks/useLocalScrapbook";
import { useNewsShortcuts } from "@/hooks/useNewsShortcuts";
import { useReadingStreak } from "@/hooks/useReadingStreak";
import type { SmartNewsArticle } from "@/lib/smartNewsFeed";
import {
  SMART_NEWS_CATEGORIES,
  formatDeliveryTime,
  type SmartNewsPreferences,
} from "@/types/smartNews";

const THEME_STORAGE_KEY = "pressdesk_theme";

interface FeedPayload {
  source: "supabase" | "ocr" | "preview";
  generatedAt: string;
  pipeline: {
    mode: string;
    targetDpi: number;
    maxPageWidthPx: number;
    tileGrid: string;
    tileOverlapRatio: number;
    dedupThreshold: number;
    engine: string;
  } | null;
  totalPapers: number;
  totalAvailableArticles: number;
  totalMatchedArticles: number;
  articles: SmartNewsArticle[];
}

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

export default function SmartNewsHomePage() {
  const router = useRouter();
  const [preferences, setPreferences] = useState<SmartNewsPreferences | null>(null);
  const [feed, setFeed] = useState<FeedPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDark, setIsDark] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeArticle, setActiveArticle] = useState<SmartNewsArticle | null>(null);
  const [watchlistOnly, setWatchlistOnly] = useState(false);
  const [scrapbookOpen, setScrapbookOpen] = useState(false);
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const [shortcutsHelpOpen, setShortcutsHelpOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);

  const userScopeId = preferences?.userId ?? null;
  const readingStreak = useReadingStreak(userScopeId);
  const scrapbook = useLocalScrapbook(userScopeId);
  const watchlist = useKeywordWatchlist(userScopeId);

  const [sendingEmail, setSendingEmail] = useState(false);
  const [sendingArticleId, setSendingArticleId] = useState<string | null>(null);
  const [sentArticleIds, setSentArticleIds] = useState<string[]>([]);
  const [emailStatus, setEmailStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [prefRes, feedRes] = await Promise.all([
        fetch("/api/smart-news", { cache: "no-store" }),
        fetch("/api/smart-news/feed", { cache: "no-store" }),
      ]);
      if (prefRes.status === 401 || feedRes.status === 401) {
        router.replace("/login?next=/smart-news/home");
        return;
      }
      const prefJson = prefRes.ok
        ? ((await prefRes.json()) as { preferences?: SmartNewsPreferences | null })
        : { preferences: null };
      const feedJson = feedRes.ok
        ? ((await feedRes.json()) as FeedPayload)
        : null;
      setPreferences(prefJson.preferences ?? null);
      setFeed(feedJson);
    } catch {
      setPreferences(null);
      setFeed(null);
    } finally {
      setIsLoading(false);
    }
  }, [router]);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
    void loadData();
  }, [loadData]);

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

  const handleSendEmailDigest = async () => {
    if (!preferences) return;
    setEmailStatus(null);
    setSendingEmail(true);
    try {
      const res = await fetch("/api/smart-news/send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: preferences.userId, mode: "digest" }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        sentTo?: string;
        sentCount?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setEmailStatus({
          type: "error",
          text: data.error ?? "Could not send email digest.",
        });
        return;
      }
      setEmailStatus({
        type: "success",
        text: `Sent entire digest (${data.sentCount ?? 0} stories) to ${data.sentTo ?? preferences.email}.`,
      });
    } catch {
      setEmailStatus({
        type: "error",
        text: "Network error while sending email digest.",
      });
    } finally {
      setSendingEmail(false);
    }
  };

  const handleSendSingleArticle = async (article: SmartNewsArticle) => {
    if (!preferences) return;
    setEmailStatus(null);
    setSendingArticleId(article.id);
    try {
      const res = await fetch("/api/smart-news/send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: preferences.userId, articleId: article.id }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        sentTo?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setEmailStatus({
          type: "error",
          text: data.error ?? "Could not send this story.",
        });
        return;
      }
      setSentArticleIds((prev) =>
        prev.includes(article.id) ? prev : [...prev, article.id]
      );
      setEmailStatus({
        type: "success",
        text: `Sent "${article.headlineEn.slice(0, 60)}${article.headlineEn.length > 60 ? "…" : ""}" to ${data.sentTo ?? preferences.email}.`,
      });
    } catch {
      setEmailStatus({
        type: "error",
        text: "Network error while sending this story.",
      });
    } finally {
      setSendingArticleId(null);
    }
  };

  const visibleArticles = useMemo(() => {
    const base = feed?.articles ?? [];
    const q = searchQuery.trim().toLowerCase();
    return base.filter((article) => {
      if (selectedCategory !== "All" && article.category !== selectedCategory) {
        return false;
      }
      if (watchlistOnly && !watchlist.findMatch(article)) {
        return false;
      }
      if (q) {
        const hay = `${article.headlineEn} ${article.summaryEn} ${article.originalHeadline} ${article.paperName} ${article.language} ${article.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [feed, selectedCategory, searchQuery, watchlistOnly, watchlist]);

  const emailEnabled = Boolean(preferences?.deliveryChannels.includes("email"));

  const handleOpenArticle = useCallback(
    (article: SmartNewsArticle, index?: number) => {
      setActiveArticle(article);
      if (typeof index === "number") {
        setFocusedIndex(index);
      }
      readingStreak.recordStoryRead(article.id);
    },
    [readingStreak]
  );

  const handleClipArticle = useCallback(
    (article: SmartNewsArticle) => {
      const added = scrapbook.toggleCutting({
        id: article.id,
        headline: article.headlineEn,
        summary: article.summaryEn,
        sourceName: article.paperName,
        language: article.language,
        category: article.category,
        pageNumber: article.pageNumber,
        date: article.editionDate,
        pdfUrl: `/paper/${article.paperSlug}?tab=epaper`,
      });
      setEmailStatus({
        type: "success",
        text: added
          ? `Clipped "${article.headlineEn.slice(0, 48)}${article.headlineEn.length > 48 ? "…" : ""}" to My Scrapbook (local only).`
          : "Removed story from My Scrapbook.",
      });
    },
    [scrapbook]
  );

  useEffect(() => {
    if (focusedIndex < 0 || typeof document === "undefined") return;
    const el = document.querySelector(`[data-sn-card-idx="${focusedIndex}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [focusedIndex]);

  useNewsShortcuts({
    enabled: Boolean(preferences && !isLoading),
    itemCount: visibleArticles.length,
    focusedIndex,
    onFocusIndexChange: setFocusedIndex,
    onClipFocused: () => {
      const target = visibleArticles[focusedIndex];
      if (target) handleClipArticle(target);
    },
    onEmailFocused: () => {
      const target = visibleArticles[focusedIndex];
      if (target && emailEnabled) void handleSendSingleArticle(target);
    },
    onWhatsAppFocused: () => {
      const target = visibleArticles[focusedIndex];
      if (!target) return;
      const shareText = encodeURIComponent(
        `${target.headlineEn}\n${target.summaryEn}\n— ${target.paperName}`
      );
      window.open(`https://wa.me/?text=${shareText}`, "_blank", "noopener,noreferrer");
    },
    onEscape: () => {
      setActiveArticle(null);
      setScrapbookOpen(false);
      setWatchlistOpen(false);
      setShortcutsHelpOpen(false);
    },
    onToggleHelp: () => setShortcutsHelpOpen((v) => !v),
  });

  return (
    <div className="min-h-screen flex flex-col bg-[var(--paper-bg)] pb-20 md:pb-0">
      <header className="sticky top-0 z-30 border-b border-[var(--ink-border)] bg-[var(--paper-surface)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--ink-border)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)] shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Newsstand</span>
            </Link>
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent-vermilion)]" />
              <span className="truncate font-editorial text-base font-bold text-[var(--ink-primary)]">
                Smart News Home
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {preferences && (
              <>
                <button
                  type="button"
                  onClick={() => setWatchlistOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-surface)] px-2.5 sm:px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
                >
                  <Star className="h-3.5 w-3.5 text-amber-500" />
                  <span className="hidden md:inline">My Watchlist</span>
                  <span className="rounded-full bg-amber-100 px-1.5 py-0.2 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                    {watchlist.keywords.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setScrapbookOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-surface)] px-2.5 sm:px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
                >
                  <Scissors className="h-3.5 w-3.5 text-[var(--accent-vermilion)]" />
                  <span className="hidden md:inline">Scrapbook</span>
                  <span className="rounded-full bg-[var(--paper-subtle)] px-1.5 py-0.2 text-[10px] font-bold text-[var(--ink-primary)]">
                    {scrapbook.cuttings.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShortcutsHelpOpen(true)}
                  title="Keyboard shortcuts (?)"
                  aria-label="Keyboard shortcuts"
                  className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--ink-border)] bg-[var(--paper-surface)] text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
                >
                  <Keyboard className="h-4 w-4" />
                </button>
              </>
            )}
            <Link
              href="/smart-news"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Preferences</span>
            </Link>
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

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 lg:px-6 space-y-6">
        {isLoading ? (
          <div className="space-y-5">
            <HeroGridSkeleton />
            <ArticleGridSkeleton count={6} />
          </div>
        ) : !preferences ? (
          <section className="mx-auto flex max-w-lg flex-col items-center rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] px-6 py-12 text-center shadow-sm">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#14202e]/8 text-[#14202e] dark:bg-[#5b93d6]/15 dark:text-[#5b93d6]">
              <Sparkles className="h-6 w-6" />
            </div>
            <h1 className="mt-4 font-editorial text-2xl font-bold text-[var(--ink-primary)]">
              Set up Smart News first
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
              Pick your favorite categories, languages, and email preferences once to
              unlock your personalized Smart News feed.
            </p>
            <Link
              href="/smart-news"
              className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#14202e] px-6 text-sm font-semibold text-[#f6f3ed] hover:bg-[#1e3a5f] dark:bg-[#5b93d6] dark:text-[#0f141b]"
            >
              Personalize Smart News
            </Link>
          </section>
        ) : (
          <>
            {/* Reading Streak & Daily Habit Bar */}
            <ReadingStreakBar
              streak={readingStreak.streak}
              readCountToday={readingStreak.readCountToday}
              goalMet={readingStreak.goalMet}
              progressPct={readingStreak.progressPct}
              hydrated={readingStreak.hydrated}
            />

            {/* Masthead Summary & Email Digest Action */}
            <section className="rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-5 shadow-xs space-y-4">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        feed?.source === "supabase" || feed?.source === "ocr"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200"
                      }`}
                    >
                      <FileText className="h-3 w-3" />
                      {(feed?.source === "supabase" || feed?.source === "ocr") && feed.pipeline
                        ? `Live OCR: ${feed.totalPapers} papers · ${feed.totalAvailableArticles} stories (${feed.pipeline.targetDpi} DPI)`
                        : "Sample Preview Feed — Run Daily ePaper OCR & Translation Pipeline to load live papers"}
                    </span>
                    <span className="text-[11px] text-[var(--ink-secondary)]">
                      {visibleArticles.length} stories matched
                    </span>
                  </div>
                  <h1 className="font-editorial text-2xl font-bold text-[var(--ink-primary)] sm:text-3xl">
                    Your Daily Smart News Brief
                  </h1>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Scheduled daily at{" "}
                    <strong>{formatDeliveryTime(preferences.deliveryTime)}</strong> · Email:{" "}
                    <strong>{preferences.email}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {emailEnabled && (
                    <button
                      type="button"
                      onClick={() => void handleSendEmailDigest()}
                      disabled={sendingEmail}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#14202e] px-4 text-xs font-semibold text-[#f6f3ed] hover:bg-[#1e3a5f] disabled:opacity-60 dark:bg-[#5b93d6] dark:text-[#0f141b]"
                    >
                      {sendingEmail ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Mail className="h-3.5 w-3.5" />
                      )}
                      {sendingEmail ? "Sending…" : "Entire Digest"}
                    </button>
                  )}

                  <Link
                    href="/smart-news"
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-4 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    Edit Preferences
                  </Link>
                </div>
              </div>

              {emailStatus && (
                <div
                  role="status"
                  className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
                    emailStatus.type === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300"
                  }`}
                >
                  {emailStatus.type === "success" && (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  )}
                  <span className="flex-1">{emailStatus.text}</span>
                  <button
                    type="button"
                    onClick={() => setEmailStatus(null)}
                    aria-label="Dismiss status"
                    className="rounded p-0.5 hover:bg-black/10"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Search & Category Filter Row */}
              <div className="flex flex-col gap-3 border-t border-[var(--ink-border)] pt-4 md:flex-row md:items-center md:justify-between">
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory("All")}
                    className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                      selectedCategory === "All"
                        ? "border-[#14202e] bg-[#14202e] text-[#f6f3ed] dark:border-[#5b93d6] dark:bg-[#5b93d6] dark:text-[#0f141b]"
                        : "border-[var(--ink-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)]"
                    }`}
                  >
                    All ({feed?.articles.length ?? 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setWatchlistOnly((v) => !v)}
                    className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                      watchlistOnly
                        ? "border-amber-500 bg-amber-500 text-white"
                        : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                    }`}
                  >
                    <Star className="h-3 w-3" />
                    Watchlist Matches Only
                  </button>
                  {SMART_NEWS_CATEGORIES.filter((c) =>
                    preferences.categories.includes(c.value)
                  ).map((cat) => (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => setSelectedCategory(cat.value)}
                      className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                        selectedCategory === cat.value
                          ? "border-[#14202e] bg-[#14202e] text-[#f6f3ed] dark:border-[#5b93d6] dark:bg-[#5b93d6] dark:text-[#0f141b]"
                          : "border-[var(--ink-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-72 shrink-0">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-secondary)]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter translated headlines…"
                    className="h-9 w-full rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] pl-8 pr-3 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-press)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-press)]/20"
                  />
                </div>
              </div>
            </section>

            {/* Articles Grid (Top 2 promoted as Featured Hero Cards) */}
            {visibleArticles.length > 0 ? (
              <div className="space-y-5">
                <section
                  aria-label="Featured Smart News stories"
                  className="grid grid-cols-1 gap-4 md:grid-cols-2"
                >
                  {visibleArticles.slice(0, 2).map((article, idx) => {
                    const watchlistMatch = watchlist.findMatch(article);
                    const clipped = scrapbook.isClipped(article.id);
                    const isFocused = focusedIndex === idx;
                    return (
                      <FeaturedStoryCard
                        key={article.id}
                        dataCardIndex={idx}
                        isFocused={isFocused}
                        headline={article.headlineEn}
                        secondaryHeadline={
                          article.originalHeadline &&
                          article.originalHeadline !== article.headlineEn
                            ? article.originalHeadline
                            : undefined
                        }
                        summary={article.summaryEn}
                        category={article.category}
                        sourceName={article.paperName}
                        language={article.language}
                        metaLabel={`p.${article.pageNumber}`}
                        eyebrowBadge={
                          watchlistMatch ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                              <Star className="h-2.5 w-2.5 fill-current" />
                              Watchlist: {watchlistMatch}
                            </span>
                          ) : undefined
                        }
                        onRead={() => handleOpenArticle(article, idx)}
                        onClip={() => handleClipArticle(article)}
                        isClipped={clipped}
                        onEmail={
                          emailEnabled
                            ? () => void handleSendSingleArticle(article)
                            : undefined
                        }
                        isSendingEmail={sendingArticleId === article.id}
                        isEmailSent={sentArticleIds.includes(article.id)}
                        onWhatsApp={() => {
                          const shareText = encodeURIComponent(
                            `${article.headlineEn}\n${article.summaryEn}\n— ${article.paperName}`
                          );
                          window.open(
                            `https://wa.me/?text=${shareText}`,
                            "_blank",
                            "noopener,noreferrer"
                          );
                        }}
                      />
                    );
                  })}
                </section>

                {visibleArticles.length > 2 && (
                  <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {visibleArticles.slice(2).map((article, offsetIdx) => {
                      const idx = offsetIdx + 2;
                  const pill =
                    CATEGORY_STYLES[article.category] ?? CATEGORY_STYLES.National;
                  const watchlistMatch = watchlist.findMatch(article);
                  const clipped = scrapbook.isClipped(article.id);
                  const isFocused = focusedIndex === idx;
                  return (
                    <article
                      key={article.id}
                      data-sn-card-idx={idx}
                      className={`flex flex-col justify-between rounded-xl border bg-[var(--paper-surface)] p-4 transition-all hover:border-[var(--accent-press)]/50 hover:shadow-md ${
                        isFocused
                          ? "border-[var(--accent-press)] ring-2 ring-[var(--accent-press)]/25"
                          : "border-[var(--ink-border)]"
                      }`}
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${pill}`}
                            >
                              {article.category}
                            </span>
                            {watchlistMatch && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                                <Star className="h-2.5 w-2.5 fill-current" />
                                Watchlist: {watchlistMatch}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-medium text-[var(--ink-secondary)]">
                            {article.language} · p.{article.pageNumber}
                          </span>
                        </div>

                        <h2 className="mt-3 font-editorial text-base font-bold leading-snug text-[var(--ink-primary)]">
                          {article.headlineEn}
                        </h2>

                        {article.originalHeadline &&
                          article.originalHeadline !== article.headlineEn && (
                            <p className="mt-1 line-clamp-1 text-xs italic text-[var(--ink-secondary)]">
                              {article.originalHeadline}
                            </p>
                          )}

                        <p className="mt-2.5 line-clamp-4 text-sm leading-relaxed text-[var(--ink-secondary)]">
                          {article.summaryEn}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--ink-border)] pt-3 text-xs">
                        <Link
                          href={`/paper/${article.paperSlug}?tab=epaper`}
                          className="truncate font-semibold text-[var(--accent-press)] hover:underline"
                        >
                          {article.paperName}
                        </Link>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleClipArticle(article)}
                            aria-label={clipped ? "Remove from scrapbook" : "Clip to scrapbook"}
                            className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                              clipped
                                ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200"
                                : "border-[var(--ink-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
                            }`}
                          >
                            <Scissors className="h-3 w-3" />
                            {clipped ? "Clipped" : "Clip"}
                          </button>
                          {emailEnabled && (
                            <button
                              type="button"
                              onClick={() => void handleSendSingleArticle(article)}
                              disabled={sendingArticleId === article.id}
                              aria-label={`Send "${article.headlineEn}" via email`}
                              className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                                sentArticleIds.includes(article.id)
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : "border-[var(--accent-press)]/30 bg-[var(--accent-press)]/10 text-[var(--accent-press)] hover:bg-[var(--accent-press)]/20"
                              }`}
                            >
                              {sendingArticleId === article.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : sentArticleIds.includes(article.id) ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : (
                                <Mail className="h-3 w-3" />
                              )}
                              {sendingArticleId === article.id
                                ? "Sending…"
                                : sentArticleIds.includes(article.id)
                                ? "Sent"
                                : "Send"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenArticle(article, idx)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--paper-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
                          >
                            <BookOpen className="h-3 w-3" />
                            Read full
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
                  </section>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center rounded-2xl border border-dashed border-[var(--ink-border)] bg-[var(--paper-surface)] py-14 text-center px-4">
                <Newspaper className="h-9 w-9 text-[var(--ink-secondary)]/60" />
                <h2 className="mt-3 font-editorial text-lg font-bold text-[var(--ink-primary)]">
                  No stories match this filter
                </h2>
                <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                  Try clearing your search or selecting another category.
                </p>
              </div>
            )}
          </>
        )}
      </main>

      {/* Full Translation Reader Modal */}
      {activeArticle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setActiveArticle(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="sn-reader-title"
        >
          <div
            className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--ink-border)] p-5">
              <div className="space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-vermilion)]">
                  {activeArticle.category} · {activeArticle.paperName} (
                  {activeArticle.language}, Page {activeArticle.pageNumber})
                </div>
                <h2
                  id="sn-reader-title"
                  className="font-editorial text-xl font-bold leading-snug text-[var(--ink-primary)]"
                >
                  {activeArticle.headlineEn}
                </h2>
                {activeArticle.originalHeadline &&
                  activeArticle.originalHeadline !== activeArticle.headlineEn && (
                    <p className="text-xs italic text-[var(--ink-secondary)]">
                      {activeArticle.originalHeadline}
                    </p>
                  )}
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

            <div className="overflow-y-auto p-5 space-y-4">
              <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] p-3.5 text-sm leading-relaxed text-[var(--ink-primary)]">
                <strong className="block text-[11px] uppercase tracking-wider text-[var(--ink-secondary)] mb-1">
                  Summary
                </strong>
                {activeArticle.summaryEn}
              </div>

              <div className="space-y-2 text-sm leading-relaxed text-[var(--ink-primary)] whitespace-pre-line">
                <strong className="block text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]">
                  Full English Translation
                </strong>
                {activeArticle.fullTextEn}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ink-border)] bg-[var(--paper-subtle)] px-5 py-3">
              <span className="text-[11px] text-[var(--ink-secondary)]">
                {activeArticle.editionDate}
                {activeArticle.effectiveDpi ? ` · ${activeArticle.effectiveDpi} DPI OCR` : ""}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleClipArticle(activeArticle)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-bg)]"
                >
                  <Scissors className="h-3 w-3 text-[var(--accent-vermilion)]" />
                  {scrapbook.isClipped(activeArticle.id) ? "Clipped" : "Clip"}
                </button>
                {emailEnabled && (
                  <button
                    type="button"
                    onClick={() => void handleSendSingleArticle(activeArticle)}
                    disabled={sendingArticleId === activeArticle.id}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--accent-press)]/30 bg-[var(--paper-surface)] px-3 text-xs font-semibold text-[var(--accent-press)] hover:bg-[var(--paper-bg)] disabled:opacity-60"
                  >
                    {sendingArticleId === activeArticle.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : sentArticleIds.includes(activeArticle.id) ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Mail className="h-3 w-3" />
                    )}
                    {sendingArticleId === activeArticle.id
                      ? "Sending…"
                      : sentArticleIds.includes(activeArticle.id)
                      ? "Sent"
                      : "Send this story"}
                  </button>
                )}
                <Link
                  href={`/paper/${activeArticle.paperSlug}?tab=epaper`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#14202e] px-3 text-xs font-semibold text-[#f6f3ed] hover:bg-[#1e3a5f] dark:bg-[#5b93d6] dark:text-[#0f141b]"
                >
                  Open Original ePaper
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Local Scrapbook Drawer (100% browser-only) */}
      <LocalScrapbook
        open={scrapbookOpen}
        onClose={() => setScrapbookOpen(false)}
        cuttings={scrapbook.cuttings}
        onUpdate={scrapbook.updateCutting}
        onRemove={scrapbook.removeCutting}
      />

      {/* Keyword Watchlist Modal */}
      <KeywordWatchlist
        open={watchlistOpen}
        onClose={() => setWatchlistOpen(false)}
        keywords={watchlist.keywords}
        onSave={watchlist.saveKeywords}
      />

      {/* Keyboard Shortcuts Cheat-Sheet Modal */}
      {shortcutsHelpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard Shortcuts"
          onClick={() => setShortcutsHelpOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Keyboard className="h-4 w-4 text-[var(--accent-press)]" />
                <h2 className="font-editorial text-base font-bold text-[var(--ink-primary)]">
                  Keyboard Shortcuts
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShortcutsHelpOpen(false)}
                aria-label="Close shortcuts help"
                className="rounded-lg border border-[var(--ink-border)] p-1 text-[var(--ink-secondary)] hover:bg-[var(--paper-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                { key: "J / K", desc: "Next / previous story card" },
                { key: "S", desc: "Clip focused story to Scrapbook" },
                { key: "E", desc: "Send focused story via Email" },
                { key: "W", desc: "Share focused story via WhatsApp" },
                { key: "Esc", desc: "Close open drawer or modal" },
                { key: "?", desc: "Toggle this shortcuts guide" },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-3 py-2"
                >
                  <span className="text-[var(--ink-secondary)]">{item.desc}</span>
                  <kbd className="rounded border border-[var(--ink-border)] bg-[var(--paper-surface)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
                    {item.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      <MobileBottomNav activeTab="smart-news" />
    </div>
  );
}
