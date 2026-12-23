"use client";

import { useEffect } from "react";
import Link from "next/link";
import { GitCompareArrows, Newspaper, X } from "lucide-react";
import type { StoryCluster } from "@/lib/indiaPulse";

interface ClusterCompareModalProps {
  cluster: StoryCluster | null;
  onClose: () => void;
}

export function ClusterCompareModal({ cluster, onClose }: ClusterCompareModalProps) {
  useEffect(() => {
    if (!cluster) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cluster, onClose]);

  if (!cluster) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Compare coverage: ${cluster.leadHeadline}`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[86vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--ink-border)] p-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
              <GitCompareArrows className="h-3.5 w-3.5" />
              Side-by-Side Coverage · {cluster.paperCount} papers · {cluster.languageCount} languages
            </div>
            <h2 className="mt-1 font-editorial text-xl font-bold text-[var(--ink-primary)]">
              {cluster.leadHeadline}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison modal"
            className="rounded-lg border border-[var(--ink-border)] p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--paper-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-2">
          {cluster.articles.map((article) => (
            <div
              key={article.id}
              className="flex flex-col justify-between rounded-xl border border-[var(--ink-border)] bg-[var(--paper-bg)] p-4"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-[var(--accent-press)]">
                    {article.paperName}
                  </span>
                  <span className="text-[var(--ink-secondary)]">
                    {article.language} · p.{article.pageNumber}
                  </span>
                </div>
                <h3 className="mt-2 font-editorial text-base font-bold leading-snug text-[var(--ink-primary)]">
                  {article.headlineEn}
                </h3>
                {article.originalHeadline &&
                  article.originalHeadline !== article.headlineEn && (
                    <p className="mt-1 text-xs italic text-[var(--ink-secondary)]">
                      {article.originalHeadline}
                    </p>
                  )}
                <p className="mt-2.5 text-xs leading-relaxed text-[var(--ink-primary)]/90">
                  {article.summaryEn}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[var(--ink-border)] pt-2.5 text-[11px]">
                <span className="text-[var(--ink-secondary)]">{article.editionDate}</span>
                <Link
                  href={`/paper/${article.paperSlug}?tab=epaper`}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--accent-press)] hover:underline"
                >
                  <Newspaper className="h-3 w-3" />
                  Open ePaper
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
