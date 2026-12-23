"use client";

import { BarChart3 } from "lucide-react";
import type { LanguageHeatmapRow } from "@/lib/indiaPulse";

interface RegionalHeatmapProps {
  rows: LanguageHeatmapRow[];
}

const CATEGORY_COLORS: Record<string, string> = {
  Politics: "bg-rose-500",
  Business: "bg-emerald-500",
  Sports: "bg-sky-500",
  Cinema: "bg-purple-500",
  Technology: "bg-indigo-500",
  Editorial: "bg-amber-500",
  National: "bg-slate-500",
  World: "bg-cyan-500",
  Education: "bg-violet-500",
  Health: "bg-teal-500",
  "Local News": "bg-orange-500",
};

export function RegionalHeatmap({ rows }: RegionalHeatmapProps) {
  if (rows.length === 0) return null;

  const legendCategories = Array.from(
    new Set(rows.flatMap((r) => r.segments.map((s) => s.category)))
  ).slice(0, 11);

  return (
    <section className="rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[var(--accent-press)]" />
          <h2 className="font-editorial text-lg font-bold text-[var(--ink-primary)]">
            Regional Front-Page Priority Heatmap
          </h2>
        </div>
        <span className="text-xs text-[var(--ink-secondary)]">
          Page 1 category share across {rows.length} languages
        </span>
      </div>

      {/* Color Legend */}
      <div className="flex flex-wrap gap-2">
        {legendCategories.map((cat) => (
          <span
            key={cat}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ink-border)] bg-[var(--paper-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ink-secondary)]"
          >
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                CATEGORY_COLORS[cat] ?? "bg-slate-400"
              }`}
            />
            {cat}
          </span>
        ))}
      </div>

      {/* Horizontal Stacked Bars */}
      <div className="space-y-2.5">
        {rows.map((row) => (
          <div key={row.language} className="grid grid-cols-1 gap-1.5 sm:grid-cols-[120px_1fr_56px] sm:items-center">
            <span className="text-xs font-semibold text-[var(--ink-primary)]">
              {row.language}
            </span>
            <div className="flex h-5 w-full overflow-hidden rounded-md bg-[var(--paper-subtle)]">
              {row.segments.map((seg) => (
                <div
                  key={`${row.language}-${seg.category}`}
                  title={`${row.language} · ${seg.category}: ${seg.count} (${seg.sharePct}%)`}
                  style={{ width: `${Math.max(seg.sharePct, 2)}%` }}
                  className={`${
                    CATEGORY_COLORS[seg.category] ?? "bg-slate-400"
                  } transition-opacity hover:opacity-85`}
                />
              ))}
            </div>
            <span className="text-[11px] font-medium text-[var(--ink-secondary)] sm:text-right">
              {row.totalPageOne} p.1
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
