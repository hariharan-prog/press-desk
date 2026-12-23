"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  Calendar,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Newspaper,
  RefreshCw,
  Rss,
  Search,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import type { ViewMode } from "@/types/epaper";

interface NavbarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedDate: string;
  availableDates: string[];
  onDateChange: (value: string) => void;
  mode: ViewMode;
  onModeChange: (mode: ViewMode) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenMobileSidebar: () => void;
  onRefreshManifest?: () => void;
  isRefreshing?: boolean;
  liveCount?: number;
  totalPapers?: number;
}

export function Navbar({
  searchQuery,
  onSearchChange,
  selectedDate,
  availableDates,
  onDateChange,
  mode,
  onModeChange,
  isDark,
  onToggleTheme,
  onOpenMobileSidebar,
  onRefreshManifest,
  isRefreshing = false,
  liveCount = 0,
  totalPapers = 52,
}: NavbarProps) {
  const router = useRouter();
  const [userName, setUserName] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [hasSmartNewsPrefs, setHasSmartNewsPrefs] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then((data: { user?: { name?: string; email?: string } | null }) => {
        if (!active) return;
        const signedIn = Boolean(data.user?.email);
        setUserName(data.user?.name ?? null);
        setUserEmail(data.user?.email ?? null);
        if (!signedIn) {
          setHasSmartNewsPrefs(false);
          return;
        }
        fetch("/api/smart-news", { cache: "no-store" })
          .then((res) => (res.ok ? res.json() : { preferences: null }))
          .then((sn: { preferences?: unknown | null }) => {
            if (!active) return;
            setHasSmartNewsPrefs(Boolean(sn.preferences));
          })
          .catch(() => {
            if (!active) return;
            setHasSmartNewsPrefs(false);
          });
      })
      .catch(() => {
        if (!active) return;
        setUserName(null);
        setUserEmail(null);
        setHasSmartNewsPrefs(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSignOut = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setUserName(null);
      setUserEmail(null);
      router.push("/login");
      router.refresh();
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--ink-border)] bg-[var(--paper-surface)]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 px-4 py-3 lg:px-6">
        {/* Left: Mobile Drawer Button + Brand */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--ink-border)] text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)] lg:hidden"
            aria-label="Open languages sidebar"
          >
            <Menu className="h-4 w-4" />
          </button>

          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#14202e] text-[#f6f3ed] dark:bg-[#5b93d6] dark:text-[#0f141b] shadow-sm transition-transform group-hover:scale-[1.03]">
              <Newspaper className="h-5 w-5" />
            </div>
            <div className="leading-tight hidden sm:block">
              <div className="font-editorial text-lg font-bold tracking-tight text-[var(--ink-primary)]">
                PressDesk
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    liveCount > 0 ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                <span>
                  {liveCount > 0
                    ? `${liveCount} Live PDFs`
                    : `${totalPapers} Papers`}
                </span>
              </div>
            </div>
          </Link>

          <Link
            href="/smart-news"
            title={
              hasSmartNewsPrefs
                ? "Smart News preferences saved — Click to view or edit"
                : "Set up personalized Smart News alerts"
            }
            className="relative inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--accent-press)]/30 bg-[var(--accent-press)]/8 px-2.5 sm:px-3 text-xs font-semibold text-[var(--accent-press)] transition-colors hover:bg-[var(--accent-press)]/15 shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Smart News</span>
            {hasSmartNewsPrefs && (
              <span
                aria-label="Preferences saved"
                className="inline-block h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-[var(--paper-surface)]"
              />
            )}
          </Link>
        </div>

        {/* Center: Search Bar */}
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-secondary)]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search newspapers, languages, headlines..."
            className="h-9 w-full rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] pl-9 pr-8 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/80 focus:border-[var(--accent-press)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-press)]/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Right: Mode Toggle + Date Picker + Sync + Theme */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Global Dual Mode Toggle */}
          <div
            className="hidden md:inline-flex items-center rounded-lg border border-[var(--ink-border)] bg-[var(--paper-subtle)] p-0.5"
            role="group"
            aria-label="Reading mode"
          >
            <button
              type="button"
              onClick={() => onModeChange("epaper")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === "epaper"
                  ? "bg-[var(--paper-surface)] text-[var(--ink-primary)] shadow-sm"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <Newspaper className="h-3.5 w-3.5" />
              ePaper
            </button>
            <button
              type="button"
              onClick={() => onModeChange("online")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === "online"
                  ? "bg-[var(--paper-surface)] text-[var(--ink-primary)] shadow-sm"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <Rss className="h-3.5 w-3.5" />
              Online News
            </button>
            <button
              type="button"
              onClick={() => onModeChange("pulse")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === "pulse"
                  ? "bg-[var(--paper-surface)] text-[var(--ink-primary)] shadow-sm"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              India Pulse
            </button>
          </div>

          {/* Date Picker */}
          <label className="relative hidden sm:inline-flex items-center">
            <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--ink-secondary)]" />
            <select
              value={selectedDate}
              onChange={(e) => onDateChange(e.target.value)}
              aria-label="Select edition date"
              className="h-9 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-surface)] pl-8 pr-3 text-xs font-medium text-[var(--ink-primary)] focus:border-[var(--accent-press)] focus:outline-none"
            >
              <option value="all">All dates</option>
              {availableDates.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>

          {/* Refresh manifest bridge */}
          {onRefreshManifest && (
            <button
              type="button"
              onClick={onRefreshManifest}
              disabled={isRefreshing}
              title="Sync manifest.json"
              aria-label="Sync manifest.json"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--ink-border)] bg-[var(--paper-surface)] text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
              />
            </button>
          )}

          {/* Theme Switcher */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--ink-border)] bg-[var(--paper-surface)] text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Login / Account */}
          {userEmail ? (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              title={`Signed in as ${userName ? `${userName} (${userEmail})` : userEmail} — Click to sign out`}
              aria-label="Sign out"
              className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="max-w-[110px] truncate">{userName || userEmail.split("@")[0]}</span>
            </button>
          ) : (
            <Link
              href="/login"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#14202e] px-3 text-xs font-semibold text-[#f6f3ed] hover:bg-[#1e3a5f] dark:bg-[#5b93d6] dark:text-[#0f141b]"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign in</span>
            </Link>
          )}
        </div>
      </div>

      {/* Mobile Mode Bar */}
      <div className="flex items-center justify-between gap-2 border-t border-[var(--ink-border)] px-4 py-2 md:hidden">
        <div className="grid flex-1 grid-cols-3 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-subtle)] p-0.5">
          <button
            type="button"
            onClick={() => onModeChange("epaper")}
            className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-semibold ${
              mode === "epaper"
                ? "bg-[var(--paper-surface)] text-[var(--ink-primary)] shadow-sm"
                : "text-[var(--ink-secondary)]"
            }`}
          >
            <Newspaper className="h-3.5 w-3.5" />
            ePaper
          </button>
          <button
            type="button"
            onClick={() => onModeChange("online")}
            className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-semibold ${
              mode === "online"
                ? "bg-[var(--paper-surface)] text-[var(--ink-primary)] shadow-sm"
                : "text-[var(--ink-secondary)]"
            }`}
          >
            <Rss className="h-3.5 w-3.5" />
            Online
          </button>
          <button
            type="button"
            onClick={() => onModeChange("pulse")}
            className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-semibold ${
              mode === "pulse"
                ? "bg-[var(--paper-surface)] text-[var(--ink-primary)] shadow-sm"
                : "text-[var(--ink-secondary)]"
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            Pulse
          </button>
        </div>
      </div>
    </header>
  );
}
