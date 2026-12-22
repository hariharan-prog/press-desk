"use client";

import { useCallback, useEffect, useState } from "react";

export interface ReadingStreakState {
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string;
  todayDate: string;
  storiesReadToday: string[];
  dailyGoal: number;
}

const DEFAULT_DAILY_GOAL = 5;

function getTodayIST(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "";
  const m = parts.find((p) => p.type === "month")?.value ?? "";
  const d = parts.find((p) => p.type === "day")?.value ?? "";
  return `${y}-${m}-${d}`;
}

function getYesterdayIST(todayIst: string): string {
  const dt = new Date(`${todayIst}T00:00:00+05:30`);
  dt.setUTCDate(dt.getUTCDate() - 1);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(dt);
  const y = parts.find((p) => p.type === "year")?.value ?? "";
  const m = parts.find((p) => p.type === "month")?.value ?? "";
  const d = parts.find((p) => p.type === "day")?.value ?? "";
  return `${y}-${m}-${d}`;
}

function storageKeyFor(userId?: string | null): string {
  const scope = userId && userId.trim() ? userId.trim() : "guest";
  return `pressdesk_reading_streak_${scope}`;
}

function buildFreshState(todayIst: string): ReadingStreakState {
  return {
    currentStreak: 1,
    longestStreak: 1,
    lastActiveDate: todayIst,
    todayDate: todayIst,
    storiesReadToday: [],
    dailyGoal: DEFAULT_DAILY_GOAL,
  };
}

export function useReadingStreak(userId?: string | null) {
  const [streak, setStreak] = useState<ReadingStreakState>({
    currentStreak: 0,
    longestStreak: 0,
    lastActiveDate: "",
    todayDate: "",
    storiesReadToday: [],
    dailyGoal: DEFAULT_DAILY_GOAL,
  });
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const key = storageKeyFor(userId);
    const todayIst = getTodayIST();
    const yesterdayIst = getYesterdayIST(todayIst);

    let next: ReadingStreakState;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) {
        next = buildFreshState(todayIst);
      } else {
        const parsed = JSON.parse(raw) as Partial<ReadingStreakState>;
        const lastDate = typeof parsed.lastActiveDate === "string" ? parsed.lastActiveDate : "";
        const prevCurrent = typeof parsed.currentStreak === "number" ? Math.max(0, parsed.currentStreak) : 0;
        const prevLongest = typeof parsed.longestStreak === "number" ? Math.max(0, parsed.longestStreak) : 0;
        const prevGoal =
          typeof parsed.dailyGoal === "number" && parsed.dailyGoal > 0
            ? Math.min(30, Math.round(parsed.dailyGoal))
            : DEFAULT_DAILY_GOAL;
        const prevRead =
          parsed.todayDate === todayIst && Array.isArray(parsed.storiesReadToday)
            ? parsed.storiesReadToday.filter((id): id is string => typeof id === "string")
            : [];

        let currentStreak = prevCurrent;
        if (lastDate === todayIst) {
          currentStreak = Math.max(1, prevCurrent);
        } else if (lastDate === yesterdayIst) {
          currentStreak = Math.max(1, prevCurrent + 1);
        } else {
          currentStreak = 1;
        }

        next = {
          currentStreak,
          longestStreak: Math.max(prevLongest, currentStreak),
          lastActiveDate: todayIst,
          todayDate: todayIst,
          storiesReadToday: prevRead,
          dailyGoal: prevGoal,
        };
      }
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      next = buildFreshState(todayIst);
    }

    setStreak(next);
    setHydrated(true);
  }, [userId]);

  const recordStoryRead = useCallback(
    (articleId: string) => {
      if (!articleId || typeof window === "undefined") return;
      const key = storageKeyFor(userId);
      const todayIst = getTodayIST();
      setStreak((prev) => {
        const baseList = prev.todayDate === todayIst ? prev.storiesReadToday : [];
        if (baseList.includes(articleId)) return prev;
        const next: ReadingStreakState = {
          ...prev,
          todayDate: todayIst,
          lastActiveDate: todayIst,
          storiesReadToday: [...baseList, articleId],
        };
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    },
    [userId]
  );

  const readCountToday = streak.storiesReadToday.length;
  const goalMet = readCountToday >= streak.dailyGoal && streak.dailyGoal > 0;
  const progressPct = Math.min(
    100,
    streak.dailyGoal > 0 ? Math.round((readCountToday / streak.dailyGoal) * 100) : 0
  );

  return {
    streak,
    hydrated,
    readCountToday,
    goalMet,
    progressPct,
    recordStoryRead,
  };
}
