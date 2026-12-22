"use client";

import { useCallback, useEffect, useState } from "react";

function storageKeyFor(userId?: string | null): string {
  const scope = userId && userId.trim() ? userId.trim() : "guest";
  return `pressdesk_keyword_watchlist_${scope}`;
}

export interface WatchlistMatchable {
  headlineEn: string;
  summaryEn: string;
  fullTextEn: string;
  originalHeadline: string;
  category: string;
}

export function useKeywordWatchlist(userId?: string | null) {
  const [keywords, setKeywords] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(storageKeyFor(userId));
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setKeywords(
            parsed
              .filter((k): k is string => typeof k === "string")
              .map((k) => k.trim())
              .filter(Boolean)
          );
        } else {
          setKeywords([]);
        }
      } else {
        setKeywords([]);
      }
    } catch {
      setKeywords([]);
    }
    setHydrated(true);
  }, [userId]);

  const saveKeywords = useCallback(
    (nextRaw: string[]) => {
      const deduped: string[] = [];
      const seen = new Set<string>();
      for (const kw of nextRaw) {
        const trimmed = kw.trim();
        if (!trimmed) continue;
        const lower = trimmed.toLowerCase();
        if (seen.has(lower)) continue;
        seen.add(lower);
        deduped.push(trimmed);
      }
      setKeywords(deduped);
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(storageKeyFor(userId), JSON.stringify(deduped));
        } catch {
          // Ignore storage quota errors
        }
      }
      return deduped;
    },
    [userId]
  );

  const findMatch = useCallback(
    (article: WatchlistMatchable): string | null => {
      if (keywords.length === 0) return null;
      const haystack = `${article.headlineEn} ${article.summaryEn} ${article.fullTextEn} ${article.originalHeadline} ${article.category}`.toLowerCase();
      for (const kw of keywords) {
        if (haystack.includes(kw.toLowerCase())) {
          return kw;
        }
      }
      return null;
    },
    [keywords]
  );

  return {
    keywords,
    hydrated,
    saveKeywords,
    findMatch,
  };
}
