"use client";

import type { ReactNode } from "react";
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  Loader2,
  Mail,
  MessageCircle,
  Scissors,
} from "lucide-react";

const ACCENT_BORDER: Record<string, string> = {
  Politics: "border-t-rose-500 md:border-l-rose-500",
  Business: "border-t-emerald-500 md:border-l-emerald-500",
  Sports: "border-t-sky-500 md:border-l-sky-500",
  Cinema: "border-t-purple-500 md:border-l-purple-500",
  Technology: "border-t-indigo-500 md:border-l-indigo-500",
  Tech: "border-t-indigo-500 md:border-l-indigo-500",
  Editorial: "border-t-amber-500 md:border-l-amber-500",
  National: "border-t-slate-500 md:border-l-slate-500",
  World: "border-t-cyan-500 md:border-l-cyan-500",
  Education: "border-t-violet-500 md:border-l-violet-500",
  Health: "border-t-teal-500 md:border-l-teal-500",
  "Local News": "border-t-orange-500 md:border-l-orange-500",
};

const CATEGORY_PILL: Record<string, string> = {
  Politics: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900",
  Business: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900",
  Sports: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900",
  Cinema: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-900",
  Technology: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-900",
  Tech: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-900",
  Editorial: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900",
  National: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  World: "bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-900",
  Education: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-900",
  Health: "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-900",
  "Local News": "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-900",
};

interface FeaturedStoryCardProps {
  headline: string;
  summary: string;
  category: string;
  sourceName: string;
  language: string;
  metaLabel: string;
  eyebrowBadge?: ReactNode;
  secondaryHeadline?: string;
  primaryActionLabel?: string;
  onRead: () => void;
  isFocused?: boolean;
  dataCardIndex?: number;
  // Optional compact secondary icon actions
  onClip?: () => void;
  isClipped?: boolean;
  clipMode?: "clip" | "bookmark";
  onEmail?: () => void;
  isSendingEmail?: boolean;
  isEmailSent?: boolean;
  onWhatsApp?: () => void;
}

export function FeaturedStoryCard({
  headline,
  summary,
  category,
  sourceName,
  language,
  metaLabel,
  eyebrowBadge,
  secondaryHeadline,
  primaryActionLabel = "Read Full Story",
  onRead,
  isFocused = false,
  dataCardIndex,
  onClip,
  isClipped = false,
  clipMode = "clip",
  onEmail,
  isSendingEmail = false,
  isEmailSent = false,
  onWhatsApp,
}: FeaturedStoryCardProps) {
  const accent = ACCENT_BORDER[category] ?? ACCENT_BORDER.National;
  const pill = CATEGORY_PILL[category] ?? CATEGORY_PILL.National;

  return (
    <article
      data-sn-card-idx={dataCardIndex}
      className={`group flex flex-col justify-between rounded-2xl border border-[var(--ink-border)] border-t-4 md:border-t md:border-l-4 ${accent} bg-[var(--paper-surface)] p-5 md:p-6 shadow-xs transition-all hover:shadow-md ${
        isFocused ? "ring-2 ring-[var(--accent-press)]/30" : ""
      }`}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${pill}`}>
              {category}
            </span>
            {eyebrowBadge}
          </div>
          <span className="text-[11px] font-medium text-[var(--ink-secondary)]">
            {language} · {metaLabel}
          </span>
        </div>

        <h2
          onClick={onRead}
          className="mt-3.5 cursor-pointer font-editorial text-xl font-bold leading-snug text-[var(--ink-primary)] group-hover:text-[var(--accent-press)] md:text-2xl"
        >
          {headline}
        </h2>

        {secondaryHeadline && (
          <p className="mt-1.5 line-clamp-1 text-xs italic text-[var(--ink-secondary)]">
            {secondaryHeadline}
          </p>
        )}

        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
          {summary}
        </p>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ink-border)] pt-3.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="truncate text-xs font-semibold text-[var(--ink-primary)]">
            {sourceName}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onClip && (
            <button
              type="button"
              onClick={onClip}
              title={
                clipMode === "bookmark"
                  ? isClipped
                    ? "Remove bookmark"
                    : "Save bookmark"
                  : isClipped
                  ? "Remove from Scrapbook"
                  : "Clip to Scrapbook"
              }
              aria-label={
                clipMode === "bookmark"
                  ? isClipped
                    ? "Remove bookmark"
                    : "Save bookmark"
                  : isClipped
                  ? "Remove from Scrapbook"
                  : "Clip to Scrapbook"
              }
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                isClipped
                  ? "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  : "border-[var(--ink-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:bg-[var(--paper-subtle)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {clipMode === "bookmark" ? (
                <Bookmark className={`h-3.5 w-3.5 ${isClipped ? "fill-current" : ""}`} />
              ) : (
                <Scissors className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          {onEmail && (
            <button
              type="button"
              onClick={onEmail}
              disabled={isSendingEmail}
              title={isEmailSent ? "Sent via Email" : "Send via Email"}
              aria-label={isEmailSent ? "Sent via Email" : "Send via Email"}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors disabled:opacity-60 ${
                isEmailSent
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "border-[var(--ink-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:bg-[var(--paper-subtle)] hover:text-[var(--accent-press)]"
              }`}
            >
              {isSendingEmail ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : isEmailSent ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <Mail className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          {onWhatsApp && (
            <button
              type="button"
              onClick={onWhatsApp}
              title="Share on WhatsApp"
              aria-label="Share on WhatsApp"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] transition-colors hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300"
            >
              <MessageCircle className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onRead}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#14202e] px-3.5 text-xs font-semibold text-[#f6f3ed] transition-colors hover:bg-[#1e3a5f] dark:bg-[#5b93d6] dark:text-[#0f141b]"
          >
            <BookOpen className="h-3.5 w-3.5" />
            {primaryActionLabel}
          </button>
        </div>
      </div>
    </article>
  );
}
