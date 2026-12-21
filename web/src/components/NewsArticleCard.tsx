"use client";

import Link from "next/link";
import { Clock, Newspaper } from "lucide-react";
import { formatRelativeTime } from "@/lib/data";
import type { NewsArticle } from "@/types/epaper";

interface NewsArticleCardProps {
  article: NewsArticle;
  compact?: boolean;
}

const CATEGORY_STYLES: Record<string, string> = {
  Politics: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900",
  Business: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900",
  Sports: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900",
  Cinema: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-900",
  Tech: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-900",
  Editorial: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900",
  National: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  World: "bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-900",
};

export function NewsArticleCard({ article, compact = false }: NewsArticleCardProps) {
  const pillStyle =
    CATEGORY_STYLES[article.category] ?? CATEGORY_STYLES.National;

  return (
    <article
      className={`flex flex-col justify-between rounded-xl border border-[var(--ink-border)] bg-[var(--paper-surface)] transition-all hover:border-[var(--accent-press)]/50 hover:shadow-md ${
        compact ? "p-4" : "p-5"
      }`}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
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
            {article.readTimeMinutes} min read
          </span>
        </div>

        <h3
          className={`mt-3 font-editorial font-bold leading-snug text-[var(--ink-primary)] ${
            article.isLead && !compact ? "text-xl" : "text-base"
          }`}
        >
          {article.title}
        </h3>

        <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
          {article.summary}
        </p>

        {article.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {article.tags.map((tag) => (
              <span
                key={tag}
                className="rounded bg-[var(--paper-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--ink-border)] pt-3 text-xs">
        <div className="truncate text-[var(--ink-secondary)]">
          <span className="font-medium text-[var(--ink-primary)]">
            {article.author}
          </span>{" "}
          · {formatRelativeTime(article.publishedAt)}
        </div>

        <Link
          href={`/paper/${article.paperSlug}?tab=online`}
          className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--accent-press)] hover:underline"
        >
          <Newspaper className="h-3.5 w-3.5" />
          {article.paperName}
        </Link>
      </div>
    </article>
  );
}
