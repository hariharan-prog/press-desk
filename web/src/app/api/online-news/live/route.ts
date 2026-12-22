import { NextResponse } from "next/server";
import { MOCK_ARTICLES } from "@/data/mockNews";
import type { Language } from "@/types/epaper";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

export interface LiveOnlineNewsItem {
  id: string;
  headline: string;
  summary: string;
  fullText: string;
  originalHeadline: string;
  sourceName: string;
  sourceSlug: string;
  language: Language;
  category: string;
  editionDate: string;
  publishedAt: string;
  readTimeMinutes: number;
  isBreaking: boolean;
  priorityScore: number;
}

interface JoinedArticleRow {
  id: string;
  epaper_id: string;
  published_date: string;
  original_language: string;
  original_headline: string;
  english_headline: string;
  english_summary: string;
  english_content: string;
  category: string;
  created_at: string;
  epapers?: {
    id: string;
    name: string;
    language: string;
  } | null;
}

const BREAKING_REGEX =
  /\b(breaking|urgent|alert|emergency|crisis|earthquake|cyclone|flood|landslide|crash|explosion|attack|blast|killed|dead|evacuat|curfew|strike|verdict|scam|arrest|war|ceasefire|missile|rbi|sensex|nifty|isro|budget|supreme court)\b/i;

const PRIORITY_CATEGORY_WEIGHT: Record<string, number> = {
  Business: 30,
  Education: 28,
  Technology: 26,
  Tech: 26,
  World: 24,
  Politics: 20,
  National: 18,
  Health: 16,
  Editorial: 14,
  Sports: 12,
  Cinema: 10,
  "Local News": 8,
};

function computePriority(category: string, headline: string, summary: string): {
  isBreaking: boolean;
  priorityScore: number;
} {
  const isBreaking = BREAKING_REGEX.test(`${headline} ${summary}`);
  const catWeight = PRIORITY_CATEGORY_WEIGHT[category] ?? 5;
  return {
    isBreaking,
    priorityScore: (isBreaking ? 100 : 0) + catWeight,
  };
}

function estimateReadMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.min(12, Math.round(words / 180) || 1));
}

function normalizeCategory(cat: string): string {
  return cat === "Tech" ? "Technology" : cat;
}

async function fetchLiveFromSupabase(): Promise<LiveOnlineNewsItem[] | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!supabaseUrl || !supabaseKey) return null;

  try {
    const params = new URLSearchParams();
    params.set(
      "select",
      "id,epaper_id,published_date,original_language,original_headline,english_headline,english_summary,english_content,category,created_at,epapers(id,name,language)"
    );
    params.set("order", "published_date.desc,created_at.desc");
    params.set("limit", "250");

    const res = await fetch(`${supabaseUrl}/rest/v1/articles?${params.toString()}`, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
      cache: "no-store",
    });
    if (!res.ok) return null;

    const rows = (await res.json()) as JoinedArticleRow[];
    if (!Array.isArray(rows) || rows.length === 0) return null;

    return rows.map((row) => {
      const cat = normalizeCategory(row.category);
      const { isBreaking, priorityScore } = computePriority(
        cat,
        row.english_headline,
        row.english_summary
      );
      return {
        id: row.id,
        headline: row.english_headline,
        summary: row.english_summary,
        fullText: row.english_content || row.english_summary,
        originalHeadline: row.original_headline || row.english_headline,
        sourceName: row.epapers?.name ?? row.epaper_id,
        sourceSlug: row.epaper_id,
        language: row.original_language as Language,
        category: cat,
        editionDate: row.published_date,
        publishedAt: row.created_at,
        readTimeMinutes: estimateReadMinutes(row.english_content || row.english_summary),
        isBreaking,
        priorityScore,
      };
    });
  } catch {
    return null;
  }
}

function buildFallbackItems(): LiveOnlineNewsItem[] {
  return MOCK_ARTICLES.map((item) => {
    const cat = normalizeCategory(item.category);
    const { isBreaking, priorityScore } = computePriority(cat, item.title, item.summary);
    return {
      id: item.id,
      headline: item.title,
      summary: item.summary,
      fullText: item.summary,
      originalHeadline: item.title,
      sourceName: item.paperName,
      sourceSlug: item.paperSlug,
      language: item.language,
      category: cat,
      editionDate: item.editionDate,
      publishedAt: item.publishedAt,
      readTimeMinutes: item.readTimeMinutes,
      isBreaking,
      priorityScore,
    };
  });
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? "").trim().toLowerCase();
    const categoryFilter = (searchParams.get("category") ?? "").trim();
    const languageFilter = (searchParams.get("language") ?? "").trim();
    const dateFilter = (searchParams.get("date") ?? "").trim();
    const limitRaw = Number(searchParams.get("limit") ?? "120");
    const limit = Number.isFinite(limitRaw) ? Math.min(250, Math.max(1, limitRaw)) : 120;

    const liveRows = await fetchLiveFromSupabase();
    const source: "supabase" | "fallback" = liveRows ? "supabase" : "fallback";
    let items = liveRows ?? buildFallbackItems();

    // Sort by: breaking/priority first, then latest date & timestamp
    items.sort((a, b) => {
      if (b.editionDate !== a.editionDate) return b.editionDate.localeCompare(a.editionDate);
      if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
      return b.publishedAt.localeCompare(a.publishedAt);
    });

    if (dateFilter && dateFilter !== "all") {
      items = items.filter((item) => item.editionDate === dateFilter);
    }
    if (languageFilter && languageFilter !== "All" && languageFilter !== "Favorites") {
      items = items.filter((item) => item.language.toLowerCase() === languageFilter.toLowerCase());
    }
    if (categoryFilter && categoryFilter !== "All") {
      if (categoryFilter === "Breaking") {
        items = items.filter((item) => item.isBreaking);
      } else {
        const normFilter = normalizeCategory(categoryFilter).toLowerCase();
        items = items.filter((item) => normalizeCategory(item.category).toLowerCase() === normFilter);
      }
    }
    if (q) {
      items = items.filter((item) => {
        const hay = `${item.headline} ${item.summary} ${item.fullText} ${item.originalHeadline} ${item.sourceName} ${item.language} ${item.category}`.toLowerCase();
        return hay.includes(q);
      });
    }

    const latestDate = items[0]?.editionDate ?? (liveRows?.[0]?.editionDate ?? null);
    const breakingHeadlines = items
      .filter((item) => item.isBreaking)
      .slice(0, 8)
      .map((item) => ({
        id: item.id,
        headline: item.headline,
        sourceName: item.sourceName,
        category: item.category,
      }));

    return NextResponse.json(
      {
        source,
        fetchedAt: new Date().toISOString(),
        latestDate,
        total: items.length,
        breakingHeadlines,
        articles: items.slice(0, limit),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to load live online news." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
