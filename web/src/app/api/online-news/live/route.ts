import { NextResponse } from "next/server";
import type { Language } from "@/types/epaper";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

const CACHE_TTL_MS = 60_000;
const FETCH_TIMEOUT_MS = 8_000;

export interface LiveOnlineNewsItem {
  id: string;
  headline: string;
  summary: string;
  fullText: string;
  sourceName: string;
  sourceUrl: string;
  coveredBy: string[];
  language: Language;
  category: string;
  editionDate: string;
  publishedAt: string;
  readTimeMinutes: number;
  isBreaking: boolean;
  priorityScore: number;
}

interface FeedConfig {
  sourceName: string;
  language: Language;
  categoryHint: string;
  url: string;
  maxItems: number;
}

interface CachedFeed {
  fetchedAt: number;
  items: LiveOnlineNewsItem[];
}

const globalForLiveRss = globalThis as typeof globalThis & {
  __pressdeskLiveRssCache?: CachedFeed;
};

function gnews(query: string): string {
  return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;
}

// 100% live online news sources — completely decoupled from print ePaper PDFs / public.articles
const LIVE_FEEDS: FeedConfig[] = [
  // Official national publisher RSS feeds
  { sourceName: "Times of India", language: "English", categoryHint: "National", url: "https://timesofindia.indiatimes.com/rssfeedstopstories.cms", maxItems: 10 },
  { sourceName: "Times of India", language: "English", categoryHint: "Business", url: "https://timesofindia.indiatimes.com/rssfeeds/1898055.cms", maxItems: 8 },
  { sourceName: "Times of India", language: "English", categoryHint: "Technology", url: "https://timesofindia.indiatimes.com/rssfeeds/66949542.cms", maxItems: 8 },
  { sourceName: "Times of India", language: "English", categoryHint: "World", url: "https://timesofindia.indiatimes.com/rssfeeds/296589292.cms", maxItems: 8 },
  { sourceName: "Times of India", language: "English", categoryHint: "Education", url: "https://timesofindia.indiatimes.com/rssfeeds/913168846.cms", maxItems: 6 },
  { sourceName: "Times of India", language: "English", categoryHint: "Sports", url: "https://timesofindia.indiatimes.com/rssfeeds/4719148.cms", maxItems: 8 },
  { sourceName: "Times of India", language: "English", categoryHint: "Cinema", url: "https://timesofindia.indiatimes.com/rssfeeds/1081479906.cms", maxItems: 6 },
  { sourceName: "Times of India", language: "English", categoryHint: "Health", url: "https://timesofindia.indiatimes.com/rssfeeds/3908999.cms", maxItems: 6 },
  { sourceName: "Hindustan Times", language: "English", categoryHint: "National", url: "https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml", maxItems: 8 },
  { sourceName: "Hindustan Times", language: "English", categoryHint: "Editorial", url: "https://www.hindustantimes.com/feeds/rss/opinion/rssfeed.xml", maxItems: 5 },
  { sourceName: "Economic Times", language: "English", categoryHint: "Business", url: "https://economictimes.indiatimes.com/rssfeedsdefault.cms", maxItems: 8 },
  { sourceName: "Siasat Daily", language: "Urdu", categoryHint: "Local News", url: "https://www.siasat.com/feed/", maxItems: 6 },
  // Live regional online news streams
  { sourceName: "Google News India", language: "English", categoryHint: "Politics", url: gnews("India Parliament government breaking news"), maxItems: 8 },
  { sourceName: "Tamil Nadu Online", language: "Tamil", categoryHint: "Local News", url: gnews("Tamil Nadu Chennai breaking news"), maxItems: 6 },
  { sourceName: "Telugu States Online", language: "Telugu", categoryHint: "Local News", url: gnews("Telangana Hyderabad Andhra Pradesh news"), maxItems: 6 },
  { sourceName: "Kerala Online", language: "Malayalam", categoryHint: "Local News", url: gnews("Kerala Kochi news"), maxItems: 5 },
  { sourceName: "Karnataka Online", language: "Kannada", categoryHint: "Local News", url: gnews("Karnataka Bengaluru news"), maxItems: 5 },
  { sourceName: "Maharashtra Online", language: "Marathi", categoryHint: "Local News", url: gnews("Maharashtra Mumbai Pune news"), maxItems: 5 },
  { sourceName: "West Bengal Online", language: "Bengali", categoryHint: "Local News", url: gnews("West Bengal Kolkata news"), maxItems: 5 },
  { sourceName: "Gujarat Online", language: "Gujarati", categoryHint: "Local News", url: gnews("Gujarat Ahmedabad Surat news"), maxItems: 5 },
  { sourceName: "Hindi Belt Online", language: "Hindi", categoryHint: "National", url: gnews("Delhi Uttar Pradesh Madhya Pradesh India news"), maxItems: 6 },
];

const BREAKING_REGEX =
  /\b(breaking|urgent|alert|emergency|crisis|earthquake|cyclone|flood|landslide|crash|explosion|attack|blast|killed|dead|evacuat\w*|curfew|strike|verdict|scam|arrest\w*|war|ceasefire|missile|rbi|sensex|nifty|isro|budget|supreme court)\b/i;

const PRIORITY_CATEGORY_WEIGHT: Record<string, number> = {
  Business: 30,
  Education: 28,
  Technology: 26,
  World: 24,
  Politics: 20,
  National: 18,
  Health: 16,
  Editorial: 14,
  Sports: 12,
  Cinema: 10,
  "Local News": 8,
};

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "has", "have", "had", "into", "over", "after", "before", "about", "says",
  "said", "will", "not", "but", "you", "your", "our", "out", "new", "more",
  "how", "why", "what", "when", "who", "india", "news",
]);

function decodeEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code: string) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) ? String.fromCharCode(n) : "";
    });
}

function stripTags(raw: string): string {
  return decodeEntities(raw)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i");
  const match = block.match(re);
  return match ? match[1].trim() : "";
}

function extractLink(block: string): string {
  const textLink = extractTag(block, "link");
  if (textLink) return stripTags(textLink);
  const hrefMatch = block.match(/<link[^>]+href=["']([^"']+)["']/i);
  return hrefMatch ? decodeEntities(hrefMatch[1]).trim() : "";
}

function stripPublisherSuffix(title: string): { cleanTitle: string; publisher: string | null } {
  const parts = title.split(/\s+[–—-]\s+/);
  if (parts.length >= 2) {
    const tail = parts[parts.length - 1].trim();
    if (tail.length > 0 && tail.length <= 42) {
      return { cleanTitle: parts.slice(0, -1).join(" - ").trim(), publisher: tail };
    }
  }
  return { cleanTitle: title.trim(), publisher: null };
}

function toIstDate(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const y = parts.find((p) => p.type === "year")?.value ?? "";
  const m = parts.find((p) => p.type === "month")?.value ?? "";
  const d = parts.find((p) => p.type === "day")?.value ?? "";
  return `${y}-${m}-${d}`;
}

function makeId(source: string, title: string): string {
  const input = `${source}|${title.toLowerCase()}`;
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `live-${(h >>> 0).toString(36)}`;
}

function classifyByKeywords(headline: string, summary: string, hint: string): string {
  const text = `${headline} ${summary}`.toLowerCase();
  const rules: Array<[string, RegExp]> = [
    ["Business", /\b(rbi|sensex|nifty|stocks?|market|gdp|inflation|economy|rupee|ipo|earnings|tariff|bank|revenue|profit)\b/],
    ["Technology", /\b(ai|artificial intelligence|software|chip|semiconductor|startup|google|microsoft|apple|meta|isro|space|satellite|5g|cyber|smartphone|ev|robot)\b/],
    ["Education", /\b(exam|neet|jee|upsc|cbse|university|college|students?|school|admissions?|scholarship|results?)\b/],
    ["Sports", /\b(cricket|ipl|test match|odi|t20|bcci|football|fifa|olympic|badminton|tennis|hockey|wicket|goal)\b/],
    ["Cinema", /\b(movie|film|box office|trailer|actor|actress|bollywood|kollywood|tollywood|ott|netflix|director)\b/],
    ["Health", /\b(health|hospital|doctor|vaccine|virus|disease|cancer|medicine|who|mental health|nutrition)\b/],
    ["Politics", /\b(parliament|lok sabha|rajya sabha|election|minister|cabinet|bjp|congress|dmk|aap|tmc|bill|assembly|cm|pm modi)\b/],
    ["World", /\b(us|usa|china|russia|ukraine|israel|gaza|iran|europe|un|trump|pakistan|bangladesh|japan|uk)\b/],
  ];
  for (const [cat, re] of rules) {
    if (re.test(text)) return cat;
  }
  return hint;
}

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
  return Math.max(1, Math.min(8, Math.round(words / 180) || 1));
}

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(words);
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersect = 0;
  for (const w of a) {
    if (b.has(w)) intersect++;
  }
  const union = a.size + b.size - intersect;
  return union === 0 ? 0 : intersect / union;
}

function clusterArticles(items: LiveOnlineNewsItem[]): LiveOnlineNewsItem[] {
  const clusters: Array<{ item: LiveOnlineNewsItem; tokens: Set<string> }> = [];
  for (const candidate of items) {
    const tokens = tokenize(candidate.headline);
    let matched = false;
    for (const c of clusters) {
      if (jaccard(tokens, c.tokens) >= 0.55) {
        if (!c.item.coveredBy.includes(candidate.sourceName)) {
          c.item.coveredBy.push(candidate.sourceName);
        }
        if (candidate.summary.length > c.item.summary.length) {
          c.item.summary = candidate.summary;
          c.item.fullText = candidate.fullText;
        }
        if (candidate.publishedAt > c.item.publishedAt) {
          c.item.publishedAt = candidate.publishedAt;
        }
        if (candidate.isBreaking) {
          c.item.isBreaking = true;
          c.item.priorityScore = Math.max(c.item.priorityScore, candidate.priorityScore);
        }
        matched = true;
        break;
      }
    }
    if (!matched) {
      clusters.push({
        item: { ...candidate, coveredBy: [candidate.sourceName] },
        tokens,
      });
    }
  }
  return clusters.map((c) => c.item);
}

async function fetchSingleFeed(cfg: FeedConfig): Promise<LiveOnlineNewsItem[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(cfg.url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; PressDeskLiveNews/1.0; +https://pressdesk-epaper.vercel.app)",
        Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
      },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const rawItems = xml.match(/<(item|entry)(?:\s[^>]*)?>[\s\S]*?<\/\1>/gi) ?? [];

    const parsed: LiveOnlineNewsItem[] = [];
    for (const block of rawItems.slice(0, cfg.maxItems * 2)) {
      const rawTitle = stripTags(extractTag(block, "title"));
      if (rawTitle.length < 18) continue;

      const { cleanTitle, publisher } = stripPublisherSuffix(rawTitle);
      const sourceName =
        cfg.sourceName.endsWith("Online") || cfg.sourceName === "Google News India"
          ? publisher || cfg.sourceName
          : cfg.sourceName;

      const rawDesc = stripTags(extractTag(block, "description") || extractTag(block, "summary"));
      const link = extractLink(block);
      const pubRaw = stripTags(extractTag(block, "pubDate") || extractTag(block, "updated"));
      const pubMs = pubRaw ? Date.parse(pubRaw) : NaN;
      const publishedAt = Number.isFinite(pubMs)
        ? new Date(pubMs).toISOString()
        : new Date().toISOString();

      const summary =
        rawDesc && !rawDesc.toLowerCase().startsWith(cleanTitle.toLowerCase().slice(0, 32))
          ? rawDesc.slice(0, 420)
          : `${cleanTitle}. Live report from ${sourceName}.`;

      const fullText = rawDesc && rawDesc.length > summary.length ? rawDesc : summary;
      const category = classifyByKeywords(cleanTitle, summary, cfg.categoryHint);
      const { isBreaking, priorityScore } = computePriority(category, cleanTitle, summary);

      parsed.push({
        id: makeId(sourceName, cleanTitle),
        headline: cleanTitle,
        summary,
        fullText,
        sourceName,
        sourceUrl: link,
        coveredBy: [sourceName],
        language: cfg.language,
        category,
        editionDate: toIstDate(publishedAt),
        publishedAt,
        readTimeMinutes: estimateReadMinutes(fullText),
        isBreaking,
        priorityScore,
      });

      if (parsed.length >= cfg.maxItems) break;
    }
    return parsed;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

async function getLiveRssItems(): Promise<{ items: LiveOnlineNewsItem[]; fetchedAt: string; cached: boolean }> {
  const now = Date.now();
  const cached = globalForLiveRss.__pressdeskLiveRssCache;
  if (cached && now - cached.fetchedAt < CACHE_TTL_MS && cached.items.length > 0) {
    return {
      items: cached.items,
      fetchedAt: new Date(cached.fetchedAt).toISOString(),
      cached: true,
    };
  }

  // Fetch all online RSS sources concurrently
  const results = await Promise.all(LIVE_FEEDS.map((cfg) => fetchSingleFeed(cfg)));
  const flat = results.flat();
  if (flat.length === 0 && cached && cached.items.length > 0) {
    return {
      items: cached.items,
      fetchedAt: new Date(cached.fetchedAt).toISOString(),
      cached: true,
    };
  }

  const clustered = clusterArticles(flat);
  clustered.sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
    return b.publishedAt.localeCompare(a.publishedAt);
  });

  globalForLiveRss.__pressdeskLiveRssCache = { fetchedAt: now, items: clustered };
  return {
    items: clustered,
    fetchedAt: new Date(now).toISOString(),
    cached: false,
  };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? "").trim().toLowerCase();
    const categoryFilter = (searchParams.get("category") ?? "").trim();
    const languageFilter = (searchParams.get("language") ?? "").trim();
    const limitRaw = Number(searchParams.get("limit") ?? "150");
    const limit = Number.isFinite(limitRaw) ? Math.min(250, Math.max(1, limitRaw)) : 150;

    const { items: allItems, fetchedAt, cached } = await getLiveRssItems();
    let items = allItems;

    if (languageFilter && languageFilter !== "All" && languageFilter !== "Favorites") {
      items = items.filter((item) => item.language.toLowerCase() === languageFilter.toLowerCase());
    }
    if (categoryFilter && categoryFilter !== "All") {
      if (categoryFilter === "Breaking") {
        items = items.filter((item) => item.isBreaking);
      } else {
        const norm = (categoryFilter === "Tech" ? "Technology" : categoryFilter).toLowerCase();
        items = items.filter((item) => item.category.toLowerCase() === norm);
      }
    }
    if (q) {
      items = items.filter((item) => {
        const hay = `${item.headline} ${item.summary} ${item.fullText} ${item.sourceName} ${item.coveredBy.join(" ")} ${item.language} ${item.category}`.toLowerCase();
        return hay.includes(q);
      });
    }

    const latestDate = items[0]?.editionDate ?? allItems[0]?.editionDate ?? null;
    const breakingHeadlines = allItems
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
        source: "live-rss",
        cached,
        fetchedAt,
        latestDate,
        total: items.length,
        sourcesCount: new Set(allItems.flatMap((i) => i.coveredBy)).size,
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
