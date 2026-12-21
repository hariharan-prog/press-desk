"use client";

import Link from "next/link";
import { BookOpen, Clock, FileText, Rss, Star } from "lucide-react";
import { formatFileSize, formatRelativeTime } from "@/lib/data";
import type { Newspaper } from "@/types/epaper";

interface NewspaperCardProps {
  paper: Newspaper;
  isFavorite: boolean;
  onToggleFavorite: (slug: string) => void;
}

export function NewspaperCard({
  paper,
  isFavorite,
  onToggleFavorite,
}: NewspaperCardProps) {
  return (
    <article className="group flex flex-col justify-between rounded-xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-4 transition-all hover:border-[var(--accent-press)]/50 hover:shadow-md">
      {/* Top row: Masthead badge + Favorite */}
      <div>
        <div className="flex items-start justify-between gap-2">
          <Link
            href={`/paper/${paper.slug}?tab=epaper`}
            className="flex items-center gap-3 min-w-0"
          >
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg font-editorial text-sm font-bold tracking-tight text-white shadow-sm"
              style={{ backgroundColor: paper.accentColor }}
              aria-hidden="true"
            >
              {paper.shortCode}
            </div>
            <div className="min-w-0">
              <h3 className="truncate font-editorial text-base font-bold leading-snug text-[var(--ink-primary)] group-hover:text-[var(--accent-press)]">
                {paper.name}
              </h3>
              <p className="truncate text-xs text-[var(--ink-secondary)]">
                {paper.language} · {paper.cityFocus}
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => onToggleFavorite(paper.slug)}
            aria-label={
              isFavorite
                ? `Remove ${paper.name} from favorites`
                : `Add ${paper.name} to favorites`
            }
            className="shrink-0 rounded-md p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--paper-subtle)] hover:text-amber-500"
          >
            <Star
              className={`h-4 w-4 ${
                isFavorite ? "fill-amber-500 text-amber-500" : ""
              }`}
            />
          </button>
        </div>

        <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
          {paper.tagline}
        </p>

        {/* Status & Meta Row */}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
          {paper.hasDownloadedPdf ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Live PDF
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--ink-border)] bg-[var(--paper-subtle)] px-2 py-0.5 font-medium text-[var(--ink-secondary)]">
              Preview Ready
            </span>
          )}

          <span className="inline-flex items-center gap-1 text-[var(--ink-secondary)]">
            <Clock className="h-3 w-3" />
            {paper.hasDownloadedPdf
              ? formatRelativeTime(paper.updatedAt)
              : paper.editionTimeIst}
          </span>

          <span className="inline-flex items-center gap-1 text-[var(--ink-secondary)]">
            <FileText className="h-3 w-3" />
            {paper.pageCount ?? paper.estimatedPages} pgs
            {paper.fileSizeBytes ? ` · ${formatFileSize(paper.fileSizeBytes)}` : ""}
          </span>
        </div>
      </div>

      {/* Dual Action Buttons */}
      <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[var(--ink-border)] pt-3">
        <Link
          href={`/paper/${paper.slug}?tab=epaper`}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#14202e] px-2.5 py-2 text-xs font-semibold text-[#f6f3ed] transition-colors hover:bg-[#1e3a5f] dark:bg-[#5b93d6] dark:text-[#0f141b] dark:hover:bg-[#77a8e0]"
        >
          <BookOpen className="h-3.5 w-3.5" />
          Read ePaper
        </Link>
        <Link
          href={`/paper/${paper.slug}?tab=online`}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-2.5 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-subtle)]"
        >
          <Rss className="h-3.5 w-3.5" />
          Online News
        </Link>
      </div>
    </article>
  );
}
