"use client";

export function HeroGridSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-1 gap-4 md:grid-cols-2 animate-pulse"
    >
      {[0, 1].map((idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-5 md:p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="h-5 w-24 rounded-full bg-slate-200 dark:bg-slate-800" />
            <div className="h-4 w-20 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="space-y-2">
            <div className="h-6 w-11/12 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-6 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="space-y-1.5">
            <div className="h-3.5 w-full rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-3.5 w-5/6 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-3.5 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="flex items-center justify-between border-t border-[var(--ink-border)] pt-3.5">
            <div className="h-4 w-28 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-8 w-28 rounded-lg bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ArticleGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 animate-pulse"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="h-5 w-20 rounded-full bg-slate-200 dark:bg-slate-800" />
            <div className="h-4 w-14 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="space-y-1.5">
            <div className="h-4 w-full rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-4 w-4/5 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="space-y-1.5">
            <div className="h-3 w-full rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-3 w-11/12 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-3 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="flex items-center justify-between border-t border-[var(--ink-border)] pt-3">
            <div className="h-3.5 w-24 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-6 w-16 rounded-md bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function IndiaPulseSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6 animate-pulse">
      {/* Audio Morning Brief Skeleton */}
      <div className="rounded-2xl border border-[var(--ink-border)] bg-slate-200/80 p-5 dark:bg-slate-800/80 space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-4 w-36 rounded-full bg-slate-300 dark:bg-slate-700" />
            <div className="h-6 w-64 rounded bg-slate-300 dark:bg-slate-700" />
          </div>
          <div className="h-10 w-28 rounded-lg bg-slate-300 dark:bg-slate-700" />
        </div>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-5">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-24 rounded-xl bg-slate-300/80 dark:bg-slate-700/80"
            />
          ))}
        </div>
      </div>

      {/* Regional Heatmap Skeleton */}
      <div className="rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-5 space-y-3">
        <div className="h-5 w-64 rounded bg-slate-200 dark:bg-slate-800" />
        {[0, 1, 2, 3, 4, 5].map((idx) => (
          <div
            key={idx}
            className="grid grid-cols-[100px_1fr_48px] items-center gap-3"
          >
            <div className="h-3.5 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-5 rounded-md bg-slate-200 dark:bg-slate-800" />
            <div className="h-3.5 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        ))}
      </div>

      {/* Story Clusters Skeleton */}
      <ArticleGridSkeleton count={6} />
    </div>
  );
}
