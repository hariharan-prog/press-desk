"use client";

import { useMemo, useState } from "react";
import { GitCompareArrows, Globe2, Layers } from "lucide-react";
import type { StoryCluster } from "@/lib/indiaPulse";

interface StoryClustersGridProps {
  clusters: StoryCluster[];
  onCompare: (cluster: StoryCluster) => void;
}

export function StoryClustersGrid({ clusters, onCompare }: StoryClustersGridProps) {
  const [multiLangOnly, setMultiLangOnly] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("All");

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(clusters.map((c) => c.category))).sort()],
    [clusters]
  );

  const visible = useMemo(() => {
    return clusters.filter((c) => {
      if (multiLangOnly && c.languageCount < 2) return false;
      if (categoryFilter !== "All" && c.category !== categoryFilter) return false;
      return true;
    });
  }, [clusters, multiLangOnly, categoryFilter]);

  const multiLangTotal = useMemo(
    () => clusters.filter((c) => c.languageCount >= 2).length,
    [clusters]
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[var(--accent-vermilion)]" />
          <h2 className="font-editorial text-lg font-bold text-[var(--ink-primary)]">
            Cross-Language Story Clusters
          </h2>
          <span className="text-xs text-[var(--ink-secondary)]">
            ({visible.length})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMultiLangOnly((v) => !v)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
              multiLangOnly
                ? "border-indigo-600 bg-indigo-600 text-white"
                : "border-[var(--ink-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
            }`}
          >
            <Globe2 className="h-3.5 w-3.5" />
            Multi-Language 2+ ({multiLangTotal})
          </button>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter clusters by category"
            className="h-8 rounded-full border border-[var(--ink-border)] bg-[var(--paper-bg)] px-3 text-xs font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-press)] focus:outline-none"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === "All" ? "All Categories" : cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--ink-border)] bg-[var(--paper-surface)] py-14 text-center text-sm text-[var(--ink-secondary)]">
          No story clusters match this filter. Try turning off Multi-Language 2+ or selecting All Categories.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.slice(0, 60).map((cluster) => (
            <article
              key={cluster.id}
              onClick={() => onCompare(cluster)}
              className="group flex cursor-pointer flex-col justify-between rounded-xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-4 transition-all hover:border-[var(--accent-press)]/60 hover:shadow-md"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full border border-[var(--ink-border)] bg-[var(--paper-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)]">
                    {cluster.category}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      cluster.languageCount >= 2
                        ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200"
                        : "bg-[var(--paper-subtle)] text-[var(--ink-secondary)]"
                    }`}
                  >
                    {cluster.languageCount} lang · {cluster.paperCount}{" "}
                    {cluster.paperCount === 1 ? "paper" : "papers"}
                  </span>
                </div>

                <h3 className="mt-3 font-editorial text-base font-bold leading-snug text-[var(--ink-primary)] group-hover:text-[var(--accent-press)]">
                  {cluster.leadHeadline}
                </h3>

                <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {cluster.leadSummary}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {cluster.languages.slice(0, 5).map((lang) => (
                    <span
                      key={lang}
                      className="rounded bg-[var(--paper-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]"
                    >
                      {lang}
                    </span>
                  ))}
                  {cluster.languages.length > 5 && (
                    <span className="text-[10px] text-[var(--ink-secondary)]">
                      +{cluster.languages.length - 5}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--ink-border)] pt-3 text-xs font-semibold text-[var(--accent-press)]">
                <span className="truncate text-[var(--ink-secondary)] font-normal">
                  {cluster.papers.slice(0, 2).join(", ")}
                  {cluster.papers.length > 2 ? ` +${cluster.papers.length - 2}` : ""}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1">
                  <GitCompareArrows className="h-3.5 w-3.5" />
                  Compare
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
