import type { SmartNewsArticle } from "@/lib/smartNewsFeed";

export interface StoryCluster {
  id: string;
  leadHeadline: string;
  leadSummary: string;
  category: string;
  languages: string[];
  papers: string[];
  languageCount: number;
  paperCount: number;
  articles: SmartNewsArticle[];
}

export interface BriefBullet {
  index: number;
  headline: string;
  takeaway: string;
  category: string;
  sourcesLabel: string;
  clusterId: string;
}

export interface HeatmapSegment {
  category: string;
  count: number;
  sharePct: number;
}

export interface LanguageHeatmapRow {
  language: string;
  totalPageOne: number;
  segments: HeatmapSegment[];
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "has", "have", "had", "into", "over", "after", "before", "about", "says",
  "said", "will", "not", "but", "you", "your", "our", "out", "new", "more",
  "how", "why", "what", "when", "who", "india", "indian", "news", "today",
  "report", "state", "govt", "government", "also", "amid", "near", "day",
  "two", "three", "one", "first", "last", "year", "years",
]);

function tokenizeToVector(text: string): Map<string, number> {
  const vec = new Map<string, number>();
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  for (const word of words) {
    vec.set(word, (vec.get(word) ?? 0) + 1);
  }
  return vec;
}

function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [term, weight] of a.entries()) {
    normA += weight * weight;
    const other = b.get(term);
    if (other !== undefined) {
      dot += weight * other;
    }
  }
  for (const weight of b.values()) {
    normB += weight * weight;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function pickPrimaryCategory(articles: SmartNewsArticle[]): string {
  const counts = new Map<string, number>();
  for (const a of articles) {
    counts.set(a.category, (counts.get(a.category) ?? 0) + 1);
  }
  let best: string = articles[0]?.category ?? "National";
  let max = 0;
  for (const [cat, c] of counts.entries()) {
    if (c > max) {
      max = c;
      best = cat;
    }
  }
  return best;
}

export function buildStoryClusters(
  articles: SmartNewsArticle[],
  threshold = 0.34
): StoryCluster[] {
  const working: Array<{
    vec: Map<string, number>;
    articles: SmartNewsArticle[];
  }> = [];

  for (const article of articles) {
    const vec = tokenizeToVector(`${article.headlineEn} ${article.summaryEn.slice(0, 140)}`);
    let bestIdx = -1;
    let bestScore = threshold;
    for (let i = 0; i < working.length; i++) {
      const score = cosineSimilarity(vec, working[i].vec);
      if (score >= bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) {
      working[bestIdx].articles.push(article);
    } else {
      working.push({ vec, articles: [article] });
    }
  }

  const clusters: StoryCluster[] = working.map((group, idx) => {
    const sorted = [...group.articles].sort(
      (a, b) => b.summaryEn.length - a.summaryEn.length
    );
    const lead = sorted[0];
    const languages = Array.from(new Set(group.articles.map((a) => a.language)));
    const papers = Array.from(new Set(group.articles.map((a) => a.paperName)));
    return {
      id: `cluster-${idx}-${lead.id}`,
      leadHeadline: lead.headlineEn,
      leadSummary: lead.summaryEn,
      category: pickPrimaryCategory(group.articles),
      languages,
      papers,
      languageCount: languages.length,
      paperCount: papers.length,
      articles: group.articles,
    };
  });

  clusters.sort((a, b) => {
    if (b.languageCount !== a.languageCount) return b.languageCount - a.languageCount;
    if (b.paperCount !== a.paperCount) return b.paperCount - a.paperCount;
    return b.leadSummary.length - a.leadSummary.length;
  });

  return clusters;
}

export function buildMorningBrief(clusters: StoryCluster[], maxItems = 5): BriefBullet[] {
  return clusters.slice(0, maxItems).map((cluster, idx) => {
    const firstSentence =
      cluster.leadSummary.split(/(?<=[.!?])\s+/)[0]?.trim() || cluster.leadSummary;
    const sourcesLabel =
      cluster.paperCount > 1
        ? `${cluster.paperCount} papers · ${cluster.languageCount} ${
            cluster.languageCount === 1 ? "language" : "languages"
          }`
        : `${cluster.papers[0]} (${cluster.languages[0]})`;

    return {
      index: idx + 1,
      headline: cluster.leadHeadline,
      takeaway: firstSentence.length > 220 ? `${firstSentence.slice(0, 217)}…` : firstSentence,
      category: cluster.category,
      sourcesLabel,
      clusterId: cluster.id,
    };
  });
}

export function buildRegionalHeatmap(articles: SmartNewsArticle[]): LanguageHeatmapRow[] {
  // Prefer true Page 1 articles; if sparse for a language, include pages 1-2
  const byLang = new Map<string, SmartNewsArticle[]>();
  for (const a of articles) {
    if (a.pageNumber <= 1) {
      const list = byLang.get(a.language) ?? [];
      list.push(a);
      byLang.set(a.language, list);
    }
  }

  // Fallback: if no page 1 articles exist at all, use full set
  const sourceMap = byLang.size > 0 ? byLang : new Map<string, SmartNewsArticle[]>();
  if (sourceMap.size === 0) {
    for (const a of articles) {
      const list = sourceMap.get(a.language) ?? [];
      list.push(a);
      sourceMap.set(a.language, list);
    }
  }

  const rows: LanguageHeatmapRow[] = [];
  for (const [language, langArticles] of sourceMap.entries()) {
    const catCounts = new Map<string, number>();
    for (const a of langArticles) {
      catCounts.set(a.category, (catCounts.get(a.category) ?? 0) + 1);
    }
    const total = langArticles.length;
    const segments: HeatmapSegment[] = Array.from(catCounts.entries())
      .map(([category, count]) => ({
        category,
        count,
        sharePct: Math.round((count / total) * 100),
      }))
      .sort((a, b) => b.count - a.count);

    rows.push({ language, totalPageOne: total, segments });
  }

  rows.sort((a, b) => b.totalPageOne - a.totalPageOne);
  return rows;
}
