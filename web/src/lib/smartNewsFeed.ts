import fs from "node:fs";
import path from "node:path";
import { MOCK_ARTICLES } from "@/data/mockNews";
import type { Language } from "@/types/epaper";
import type { NewsCategory, SmartNewsPreferences } from "@/types/smartNews";

export function getTodayIST(): string {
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

export interface SmartNewsArticle {
  id: string;
  paperSlug: string;
  paperName: string;
  language: Language;
  editionDate: string;
  pageNumber: number;
  headlineEn: string;
  summaryEn: string;
  fullTextEn: string;
  originalHeadline: string;
  category: NewsCategory;
  engine: string;
  effectiveDpi: number | null;
  extractedAt: string;
  regionState?: string;
}

export interface SmartNewsFeedResponse {
  source: "supabase" | "ocr" | "preview";
  generatedAt: string;
  totalPapers: number;
  totalArticles: number;
  pipeline: {
    mode: string;
    targetDpi: number;
    maxPageWidthPx: number;
    tileGrid: string;
    tileOverlapRatio: number;
    dedupThreshold: number;
    engine: string;
  } | null;
  articles: SmartNewsArticle[];
}

export interface UserPreferencesRow {
  user_id: string;
  preferred_categories: string[];
  preferred_languages: string[];
  preferred_states: string[];
  keywords: string[];
  updated_at?: string;
}

export interface ArticleQueryFilters {
  date?: string | null;
  category?: string | null;
  language?: string | null;
  state?: string | null;
  query?: string | null;
  preferences?: SmartNewsPreferences | null;
  userPreferences?: UserPreferencesRow | null;
  limit?: number;
}

interface JoinedArticleRow {
  id: string;
  epaper_id: string;
  published_date: string;
  original_language: string;
  original_headline: string;
  original_content: string;
  english_headline: string;
  english_summary: string;
  english_content: string;
  category: string;
  page_number: number;
  created_at: string;
  epapers?: {
    id: string;
    name: string;
    language: string;
    region_state: string;
  } | null;
}

interface LegacySupabaseArticleRow {
  id: string;
  paper_slug: string;
  paper_name: string;
  language: string;
  edition_date: string;
  page_number: number;
  headline_en: string;
  summary_en: string;
  full_text_en: string;
  original_headline: string;
  category: string;
  engine: string;
  effective_dpi: number | null;
  extracted_at: string;
}

const FEED_FILE = path.join(
  process.cwd(),
  "public",
  "data",
  "smart-news-feed.json"
);

function mapCategory(cat: string): NewsCategory {
  if (cat === "Tech") return "Technology";
  const allowed: NewsCategory[] = [
    "Politics",
    "Business",
    "Sports",
    "Cinema",
    "Technology",
    "Editorial",
    "National",
    "World",
    "Education",
    "Health",
    "Local News",
  ];
  return allowed.includes(cat as NewsCategory) ? (cat as NewsCategory) : "National";
}

function encodeInList(values: string[]): string {
  const safe = values
    .map((v) => v.trim())
    .filter(Boolean)
    .map((v) => `"${v.replace(/"/g, "")}"`);
  return `(${safe.join(",")})`;
}

function buildPreviewFeed(): SmartNewsFeedResponse {
  const articles: SmartNewsArticle[] = MOCK_ARTICLES.map((item) => ({
    id: item.id,
    paperSlug: item.paperSlug,
    paperName: item.paperName,
    language: item.language,
    editionDate: item.editionDate,
    pageNumber: 1,
    headlineEn: item.title,
    summaryEn: item.summary,
    fullTextEn: item.summary,
    originalHeadline: item.title,
    category: mapCategory(item.category),
    engine: "preview-catalog",
    effectiveDpi: null,
    extractedAt: item.publishedAt,
  }));

  return {
    source: "preview",
    generatedAt: new Date().toISOString(),
    totalPapers: new Set(articles.map((a) => a.paperSlug)).size,
    totalArticles: articles.length,
    pipeline: null,
    articles,
  };
}

function interleaveByPaper(articles: SmartNewsArticle[]): SmartNewsArticle[] {
  const buckets = new Map<string, SmartNewsArticle[]>();
  for (const article of articles) {
    const existing = buckets.get(article.paperSlug);
    if (existing) {
      existing.push(article);
    } else {
      buckets.set(article.paperSlug, [article]);
    }
  }
  const lists = Array.from(buckets.values());
  const mixed: SmartNewsArticle[] = [];
  let round = 0;
  let added = true;
  while (added) {
    added = false;
    for (const list of lists) {
      if (round < list.length) {
        mixed.push(list[round]);
        added = true;
      }
    }
    round++;
  }
  return mixed;
}

/**
 * Primary production query: reads pre-processed, pre-translated, pre-categorized
 * articles from Supabase public.articles (joined with public.epapers) using the
 * composite index (published_date DESC, category, original_language).
 */
async function loadFromArticlesTable(
  filters?: ArticleQueryFilters
): Promise<SmartNewsFeedResponse | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!supabaseUrl || !supabaseKey) return null;

  try {
    const baseParams = new URLSearchParams();
    const joinSelect = filters?.state || filters?.userPreferences?.preferred_states?.length
      ? "epapers!inner(id,name,language,region_state)"
      : "epapers(id,name,language,region_state)";
    baseParams.set(
      "select",
      `id,epaper_id,published_date,original_language,original_headline,original_content,english_headline,english_summary,english_content,category,page_number,created_at,${joinSelect}`
    );
    baseParams.set("order", "published_date.desc,created_at.desc");

    if (filters?.date && /^\d{4}-\d{2}-\d{2}$/.test(filters.date)) {
      baseParams.set("published_date", `eq.${filters.date}`);
    }

    const categories =
      filters?.category && filters.category !== "All"
        ? [filters.category]
        : filters?.userPreferences?.preferred_categories?.length
        ? filters.userPreferences.preferred_categories
        : filters?.preferences?.categories?.length
        ? filters.preferences.categories
        : [];
    if (categories.length > 0) {
      baseParams.set("category", `in.${encodeInList(categories)}`);
    }

    const languages =
      filters?.language && filters.language !== "All"
        ? [filters.language]
        : filters?.userPreferences?.preferred_languages?.length
        ? filters.userPreferences.preferred_languages
        : filters?.preferences?.preferredLanguages?.length
        ? filters.preferences.preferredLanguages
        : [];
    if (languages.length > 0) {
      baseParams.set("original_language", `in.${encodeInList(languages)}`);
    }

    const states =
      filters?.state && filters.state !== "All"
        ? [filters.state]
        : filters?.userPreferences?.preferred_states?.length
        ? filters.userPreferences.preferred_states
        : [];
    if (states.length > 0) {
      baseParams.set("epapers.region_state", `in.${encodeInList(states)}`);
    }

    // Paginate past PostgREST's 1,000-row cap so ALL ~51 papers are loaded
    const maxTotal = Math.min(2500, Math.max(1, filters?.limit ?? 2500));
    const pageSize = Math.min(1000, maxTotal);
    const rows: JoinedArticleRow[] = [];

    for (let offset = 0; offset < maxTotal; offset += pageSize) {
      const params = new URLSearchParams(baseParams);
      params.set("limit", String(Math.min(pageSize, maxTotal - offset)));
      params.set("offset", String(offset));

      const endpoint = `${supabaseUrl}/rest/v1/articles?${params.toString()}`;
      const res = await fetch(endpoint, {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        cache: "no-store",
      });
      if (!res.ok) break;

      const chunk = (await res.json()) as JoinedArticleRow[];
      if (!Array.isArray(chunk) || chunk.length === 0) break;
      rows.push(...chunk);
      if (chunk.length < pageSize) break;
    }

    if (rows.length === 0) return null;

    let articles: SmartNewsArticle[] = rows.map((row) => ({
      id: row.id,
      paperSlug: row.epaper_id,
      paperName: row.epapers?.name ?? row.epaper_id,
      language: row.original_language as Language,
      editionDate: row.published_date,
      pageNumber: row.page_number,
      headlineEn: row.english_headline,
      summaryEn: row.english_summary,
      fullTextEn: row.english_content,
      originalHeadline: row.original_headline,
      category: mapCategory(row.category),
      engine: "gemini-vision",
      effectiveDpi: 160,
      extractedAt: row.created_at,
      regionState: row.epapers?.region_state,
    }));

    const keywords = filters?.userPreferences?.keywords?.filter(Boolean) ?? [];
    if (keywords.length > 0) {
      const lowered = keywords.map((k) => k.toLowerCase());
      articles = articles.filter((a) => {
        const hay = `${a.headlineEn} ${a.summaryEn} ${a.fullTextEn}`.toLowerCase();
        return lowered.some((kw) => hay.includes(kw));
      });
    }

    // Round-robin interleave across all newspapers so every paper appears evenly
    articles = interleaveByPaper(articles);

    return {
      source: "supabase",
      generatedAt: rows[0]?.created_at ?? new Date().toISOString(),
      totalPapers: new Set(articles.map((a) => a.paperSlug)).size,
      totalArticles: articles.length,
      pipeline: {
        mode: "standalone-pipeline-ocr",
        targetDpi: 250,
        maxPageWidthPx: 3600,
        tileGrid: "2x2",
        tileOverlapRatio: 0.15,
        dedupThreshold: 0.78,
        engine: "tesseract+deep-translator",
      },
      articles,
    };
  } catch {
    return null;
  }
}

async function loadFromLegacySmartNewsTable(): Promise<SmartNewsFeedResponse | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!supabaseUrl || !supabaseKey) return null;

  try {
    const endpoint = `${supabaseUrl}/rest/v1/smart_news_articles?select=*&order=edition_date.desc,extracted_at.desc&limit=500`;
    const res = await fetch(endpoint, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as LegacySupabaseArticleRow[];
    if (!Array.isArray(rows) || rows.length === 0) return null;

    const articles: SmartNewsArticle[] = rows.map((row) => ({
      id: row.id,
      paperSlug: row.paper_slug,
      paperName: row.paper_name,
      language: row.language as Language,
      editionDate: row.edition_date,
      pageNumber: row.page_number,
      headlineEn: row.headline_en,
      summaryEn: row.summary_en,
      fullTextEn: row.full_text_en,
      originalHeadline: row.original_headline,
      category: mapCategory(row.category),
      engine: row.engine,
      effectiveDpi: row.effective_dpi,
      extractedAt: row.extracted_at,
    }));

    const dpiSample = articles.find((a) => a.effectiveDpi)?.effectiveDpi ?? 380;
    return {
      source: "supabase",
      generatedAt: articles[0]?.extractedAt ?? new Date().toISOString(),
      totalPapers: new Set(articles.map((a) => a.paperSlug)).size,
      totalArticles: articles.length,
      pipeline: {
        mode: "tiled-high-dpi-ocr",
        targetDpi: dpiSample,
        maxPageWidthPx: 4200,
        tileGrid: "2x2",
        tileOverlapRatio: 0.15,
        dedupThreshold: 0.78,
        engine: articles[0]?.engine ?? "gemini",
      },
      articles,
    };
  } catch {
    return null;
  }
}

export async function loadSmartNewsFeed(
  filters?: ArticleQueryFilters
): Promise<SmartNewsFeedResponse> {
  // 1. Primary: indexed public.articles table populated by standalone pipeline/processor.py
  const pipelineFeed = await loadFromArticlesTable(filters);
  if (pipelineFeed) return pipelineFeed;

  // 2. Backwards-compatible fallback to existing public.smart_news_articles
  const legacyCloudFeed = await loadFromLegacySmartNewsTable();
  if (legacyCloudFeed) return legacyCloudFeed;

  // 3. Local JSON snapshot fallback (if present)
  try {
    if (fs.existsSync(FEED_FILE)) {
      const raw = fs.readFileSync(FEED_FILE, "utf8").trim();
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SmartNewsFeedResponse>;
        if (parsed && Array.isArray(parsed.articles) && parsed.articles.length > 0) {
          return {
            source: "ocr",
            generatedAt: parsed.generatedAt ?? new Date().toISOString(),
            totalPapers:
              parsed.totalPapers ?? new Set(parsed.articles.map((a) => a.paperSlug)).size,
            totalArticles: parsed.totalArticles ?? parsed.articles.length,
            pipeline: parsed.pipeline ?? null,
            articles: parsed.articles,
          };
        }
      }
    }
  } catch {
    // Fall through to preview catalog
  }

  // 4. Final fallback only before the first pipeline run populates Supabase
  return buildPreviewFeed();
}

export function filterSmartNewsArticles(
  articles: SmartNewsArticle[],
  options: {
    preferences?: SmartNewsPreferences | null;
    userPreferences?: UserPreferencesRow | null;
    category?: string | null;
    language?: string | null;
    state?: string | null;
    query?: string | null;
  }
): SmartNewsArticle[] {
  const { preferences, userPreferences, category, language, state, query } = options;
  const normalizedQuery = (query ?? "").trim().toLowerCase();

  let list = articles;

  if (category && category !== "All") {
    list = list.filter((a) => a.category.toLowerCase() === category.toLowerCase());
  } else if (userPreferences && userPreferences.preferred_categories.length > 0) {
    const catSet = new Set(userPreferences.preferred_categories.map((c) => c.toLowerCase()));
    list = list.filter((a) => catSet.has(a.category.toLowerCase()));
  } else if (preferences && preferences.categories.length > 0) {
    const catSet = new Set(preferences.categories.map((c) => c.toLowerCase()));
    list = list.filter((a) => catSet.has(a.category.toLowerCase()));
  }

  if (language && language !== "All") {
    list = list.filter((a) => a.language.toLowerCase() === language.toLowerCase());
  } else if (userPreferences && userPreferences.preferred_languages.length > 0) {
    const langSet = new Set(userPreferences.preferred_languages.map((l) => l.toLowerCase()));
    list = list.filter((a) => langSet.has(a.language.toLowerCase()));
  } else if (preferences && preferences.preferredLanguages.length > 0) {
    const langSet = new Set(preferences.preferredLanguages.map((l) => l.toLowerCase()));
    list = list.filter((a) => langSet.has(a.language.toLowerCase()));
  }

  if (state && state !== "All") {
    list = list.filter(
      (a) => !a.regionState || a.regionState.toLowerCase() === state.toLowerCase()
    );
  } else if (userPreferences && userPreferences.preferred_states.length > 0) {
    const stateSet = new Set(userPreferences.preferred_states.map((s) => s.toLowerCase()));
    list = list.filter(
      (a) => !a.regionState || stateSet.has(a.regionState.toLowerCase())
    );
  }

  const keywords = userPreferences?.keywords?.filter(Boolean) ?? [];
  if (keywords.length > 0) {
    const lowered = keywords.map((k) => k.toLowerCase());
    list = list.filter((a) => {
      const hay = `${a.headlineEn} ${a.summaryEn} ${a.fullTextEn}`.toLowerCase();
      return lowered.some((kw) => hay.includes(kw));
    });
  }

  if (normalizedQuery) {
    list = list.filter((a) => {
      const hay = `${a.headlineEn} ${a.summaryEn} ${a.originalHeadline} ${a.paperName} ${a.language} ${a.category}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }

  return list;
}
