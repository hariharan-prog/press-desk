"use client";

import { useCallback, useEffect, useState } from "react";

export type CuttingTag = "Exam Prep" | "Business" | "Important" | "Read Later" | (string & {});

export interface ScrapbookCutting {
  id: string;
  headline: string;
  summary: string;
  sourceName: string;
  language: string;
  category: string;
  pageNumber: number;
  date: string;
  pdfUrl: string;
  personalNote: string;
  tag: CuttingTag;
  savedAt: string;
}

export const PRESET_CUTTING_TAGS: string[] = [
  "Exam Prep",
  "Business",
  "Important",
  "Read Later",
];

function storageKeyFor(userId?: string | null): string {
  const scope = userId && userId.trim() ? userId.trim() : "guest";
  return `pressdesk_local_scrapbook_${scope}`;
}

export function useLocalScrapbook(userId?: string | null) {
  const [cuttings, setCuttings] = useState<ScrapbookCutting[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const key = storageKeyFor(userId);
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setCuttings(
            parsed.filter(
              (item): item is ScrapbookCutting =>
                Boolean(item) &&
                typeof item === "object" &&
                typeof (item as ScrapbookCutting).id === "string" &&
                typeof (item as ScrapbookCutting).headline === "string"
            )
          );
        } else {
          setCuttings([]);
        }
      } else {
        setCuttings([]);
      }
    } catch {
      setCuttings([]);
    }
    setHydrated(true);
  }, [userId]);

  const persist = useCallback(
    (next: ScrapbookCutting[]) => {
      if (typeof window === "undefined") return;
      try {
        localStorage.setItem(storageKeyFor(userId), JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
    },
    [userId]
  );

  const isClipped = useCallback(
    (id: string) => cuttings.some((c) => c.id === id),
    [cuttings]
  );

  const addCutting = useCallback(
    (entry: Omit<ScrapbookCutting, "savedAt">) => {
      setCuttings((prev) => {
        const existingIdx = prev.findIndex((c) => c.id === entry.id);
        const item: ScrapbookCutting = {
          ...entry,
          savedAt: new Date().toISOString(),
        };
        const next =
          existingIdx >= 0
            ? prev.map((c, idx) => (idx === existingIdx ? item : c))
            : [item, ...prev];
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const toggleCutting = useCallback(
    (entry: Omit<ScrapbookCutting, "savedAt" | "personalNote" | "tag"> & {
      tag?: CuttingTag;
      personalNote?: string;
    }) => {
      let added = false;
      setCuttings((prev) => {
        const exists = prev.some((c) => c.id === entry.id);
        if (exists) {
          added = false;
          const next = prev.filter((c) => c.id !== entry.id);
          persist(next);
          return next;
        }
        added = true;
        const item: ScrapbookCutting = {
          ...entry,
          tag: entry.tag ?? "Read Later",
          personalNote: entry.personalNote ?? "",
          savedAt: new Date().toISOString(),
        };
        const next = [item, ...prev];
        persist(next);
        return next;
      });
      return added;
    },
    [persist]
  );

  const updateCutting = useCallback(
    (id: string, updates: Partial<Pick<ScrapbookCutting, "personalNote" | "tag">>) => {
      setCuttings((prev) => {
        const next = prev.map((c) => (c.id === id ? { ...c, ...updates } : c));
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const removeCutting = useCallback(
    (id: string) => {
      setCuttings((prev) => {
        const next = prev.filter((c) => c.id !== id);
        persist(next);
        return next;
      });
    },
    [persist]
  );

  return {
    cuttings,
    hydrated,
    isClipped,
    addCutting,
    toggleCutting,
    updateCutting,
    removeCutting,
  };
}
