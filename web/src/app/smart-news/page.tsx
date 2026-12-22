"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Moon,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { SmartNewsForm } from "@/components/SmartNewsForm";
import { SmartNewsSummary } from "@/components/SmartNewsSummary";
import type { SmartNewsPreferences } from "@/types/smartNews";

const THEME_STORAGE_KEY = "pressdesk_theme";

interface ToastMessage {
  text: string;
}

export default function SmartNewsPage() {
  const router = useRouter();
  const [preferences, setPreferences] = useState<SmartNewsPreferences | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));

    let active = true;
    fetch("/api/smart-news", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/login?next=/smart-news");
          return null;
        }
        if (!res.ok) throw new Error("Failed to load preferences");
        return (await res.json()) as {
          preferences: SmartNewsPreferences | null;
        };
      })
      .then((data) => {
        if (!active || !data) return;
        setPreferences(data.preferences ?? null);
        setLoadError(null);
      })
      .catch(() => {
        if (!active) return;
        setLoadError("Could not load your saved preferences. Please refresh the page.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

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

  const handleSaveSuccess = (saved: SmartNewsPreferences, wasEdit: boolean) => {
    setPreferences(saved);
    setIsEditing(false);
    setToast({
      text: wasEdit
        ? "Your Smart News preferences have been updated."
        : "Smart News preferences saved! You won't need to fill this again.",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const showForm = !preferences || isEditing;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--paper-bg)]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--ink-border)] bg-[var(--paper-surface)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--ink-border)] px-3 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-subtle)] shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Newsstand</span>
            </Link>

            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#14202e] text-[#f6f3ed] dark:bg-[#5b93d6] dark:text-[#0f141b]">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="truncate font-editorial text-base font-bold text-[var(--ink-primary)]">
                Smart News
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--ink-border)] bg-[var(--paper-surface)] text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-subtle)]"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 sm:py-10 space-y-6">
        {/* Welcome Header */}
        <section className="space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ink-border)] bg-[var(--paper-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--ink-secondary)]">
            <Sparkles className="h-3 w-3 text-[var(--accent-vermilion)]" />
            {preferences
              ? isEditing
                ? "Editing Saved Preferences"
                : "Personalized Alert Profile"
              : "One-Time Setup"}
          </div>
          <h1 className="font-editorial text-3xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-4xl">
            {preferences && !isEditing
              ? "Your Smart News Preferences"
              : isEditing
              ? "Update Your Smart News"
              : "Personalize Your Daily Smart News"}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-[var(--ink-secondary)]">
            {preferences && !isEditing
              ? "Your preferences are securely saved in this browser and synced with our server. Update your topics, languages, or alert channels anytime."
              : "Set up your favorite news categories, languages, and WhatsApp/Email delivery preferences once — we'll remember them every time you visit."}
          </p>
        </section>

        {loadError && (
          <div
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
          >
            {loadError}
          </div>
        )}

        {isLoading ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] py-20 text-sm text-[var(--ink-secondary)]">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-press)]" />
            <span>Loading your Smart News preferences…</span>
          </div>
        ) : showForm ? (
          <SmartNewsForm
            key={isEditing ? `edit-${preferences?.updatedAt}` : "create"}
            mode={isEditing && preferences ? "edit" : "create"}
            initialValues={isEditing ? preferences : null}
            onSuccess={(saved) => handleSaveSuccess(saved, Boolean(isEditing && preferences))}
            onCancel={isEditing ? () => setIsEditing(false) : undefined}
          />
        ) : (
          <SmartNewsSummary
            preferences={preferences}
            onEdit={() => setIsEditing(true)}
          />
        )}
      </main>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-600 px-4 py-3 text-xs font-semibold text-white shadow-xl dark:border-emerald-700"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 hover:bg-white/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
