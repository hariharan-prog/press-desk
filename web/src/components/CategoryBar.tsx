"use client";

import { NEWS_CATEGORIES } from "@/data/mockNews";
import type { NewsCategory } from "@/types/epaper";

interface CategoryBarProps {
  selected: NewsCategory;
  onSelect: (category: NewsCategory) => void;
  stickyOffsetClass?: string;
}

export function CategoryBar({
  selected,
  onSelect,
  stickyOffsetClass = "top-[61px]",
}: CategoryBarProps) {
  return (
    <div
      className={`sticky ${stickyOffsetClass} z-20 border-b border-[var(--ink-border)] bg-[var(--paper-bg)]/95 backdrop-blur-md`}
    >
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-4 py-2.5 lg:px-6">
        {NEWS_CATEGORIES.map((category) => {
          const active = selected === category;
          return (
            <button
              key={category}
              type="button"
              onClick={() => onSelect(category)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                active
                  ? "border-[#14202e] bg-[#14202e] text-[#f6f3ed] dark:border-[#5b93d6] dark:bg-[#5b93d6] dark:text-[#0f141b] shadow-sm"
                  : "border-[var(--ink-border)] bg-[var(--paper-surface)] text-[var(--ink-secondary)] hover:border-[var(--ink-primary)]/40 hover:text-[var(--ink-primary)]"
              }`}
            >
              {category}
            </button>
          );
        })}
      </div>
    </div>
  );
}
