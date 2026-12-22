"use client";

import { useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Flame, Trophy } from "lucide-react";
import type { ReadingStreakState } from "@/hooks/useReadingStreak";

interface ReadingStreakBarProps {
  streak: ReadingStreakState;
  readCountToday: number;
  goalMet: boolean;
  progressPct: number;
  hydrated: boolean;
}

export function ReadingStreakBar({
  streak,
  readCountToday,
  goalMet,
  progressPct,
  hydrated,
}: ReadingStreakBarProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (!hydrated) return null;

  return (
    <section
      aria-label="Reading streak and daily habit tracker"
      className="rounded-xl border border-[var(--ink-border)] bg-[var(--paper-surface)] px-4 py-2.5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-xs font-bold text-orange-700 dark:border-orange-900 dark:bg-orange-950/50 dark:text-orange-300">
            <Flame className="h-3.5 w-3.5" />
            {streak.currentStreak}-Day Streak
          </span>

          {goalMet && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Daily Goal Hit!
            </span>
          )}

          {!collapsed && (
            <span className="text-xs text-[var(--ink-secondary)]">
              <strong className="text-[var(--ink-primary)]">{readCountToday}</strong> of{" "}
              {streak.dailyGoal} stories read today
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {!collapsed && (
            <>
              <div className="hidden sm:flex items-center gap-2">
                <div
                  role="progressbar"
                  aria-valuenow={progressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2 w-28 overflow-hidden rounded-full bg-[var(--paper-subtle)]"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      goalMet ? "bg-emerald-500" : "bg-[var(--accent-press)]"
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <span className="text-[11px] font-medium text-[var(--ink-secondary)]">
                  {progressPct}%
                </span>
              </div>

              <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-[var(--ink-secondary)]">
                <Trophy className="h-3 w-3 text-amber-500" />
                Best: {streak.longestStreak}d
              </span>
            </>
          )}

          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand reading streak bar" : "Collapse reading streak bar"}
            className="rounded-md p-1 text-[var(--ink-secondary)] hover:bg-[var(--paper-subtle)] hover:text-[var(--ink-primary)]"
          >
            {collapsed ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--paper-subtle)] sm:hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              goalMet ? "bg-emerald-500" : "bg-[var(--accent-press)]"
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}
    </section>
  );
}
