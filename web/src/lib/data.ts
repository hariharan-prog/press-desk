import { MOCK_ARTICLES, MOCK_NEWSPAPERS } from "@/data/mockNews";
import type { Edition, Language, Manifest, NewsArticle, NewsCategory, Newspaper } from "@/types/epaper";

export const EMPTY_MANIFEST: Manifest = {
  version: 1,
  generatedAt: new Date(0).toISOString(),
  totalEditions: 0,
  totalPapers: 0,
  availableDates: [],
  languages: [],
  papers: [],
  editions: [],
};

interface SupabaseEditionRow {
  id: string;
  paper_slug: string;
  paper_name: string;
  language: string;
  edition_date: string;
  pdf_url: string;
  download_url: string | null;
  file_name: string;
  file_size_bytes: number | null;
  page_count: number | null;
  updated_at: string;
}

function buildManifestFromEditions(editions: Edition[]): Manifest {
  const paperMap = new Map<
    string,
    { slug: string; name: string; language: string; latestDate: string; latestPdfUrl: string; dates: Set<string> }
  >();
  const dateSet = new Set<string>();
  const langSet = new Set<string>();

  for (const ed of editions) {
    dateSet.add(ed.date);
    langSet.add(ed.language);
    const existing = paperMap.get(ed.paperSlug);
    if (!existing) {
      paperMap.set(ed.paperSlug, {
        slug: ed.paperSlug,
        name: ed.paperName,
        language: ed.language,
        latestDate: ed.date,
        latestPdfUrl: ed.pdfUrl,
        dates: new Set([ed.date]),
      });
    } else {
      existing.dates.add(ed.date);
      if (ed.date >= existing.latestDate) {
        existing.latestDate = ed.date;
        existing.latestPdfUrl = ed.pdfUrl;
      }
    }
  }

  return {
    version: 1,
    generatedAt: editions[0]?.updatedAt ?? new Date().toISOString(),
    totalEditions: editions.length,
    totalPapers: paperMap.size,
    availableDates: Array.from(dateSet).sort((a, b) => b.localeCompare(a)),
    languages: Array.from(langSet).sort(),
    papers: Array.from(paperMap.values()).map((p) => ({
      slug: p.slug,
      name: p.name,
      language: p.language,
      latestDate: p.latestDate,
      latestPdfUrl: p.latestPdfUrl,
      editionCount: p.dates.size,
      dates: Array.from(p.dates).sort((a, b) => b.localeCompare(a)),
    })),
    editions,
  };
}

/**
 * Loads live editions from Supabase Postgres when configured (zero-storage Google Drive Preview mode),
 * otherwise falls back to the local /data/manifest.json written by the Python harvester bot.
 */
export async function fetchManifest(): Promise<Manifest> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (supabaseUrl && supabaseKey) {
    try {
      const endpoint = `${supabaseUrl.replace(/\/$/, "")}/rest/v1/editions?select=*&order=edition_date.desc,paper_name.asc`;
      const res = await fetch(endpoint, {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        cache: "no-store",
      });
      if (res.ok) {
        const rows = (await res.json()) as SupabaseEditionRow[];
        if (Array.isArray(rows) && rows.length > 0) {
          const editions: Edition[] = rows.map((row) => ({
            id: row.id,
            paperSlug: row.paper_slug,
            paperName: row.paper_name,
            language: row.language as Language,
            date: row.edition_date,
            pdfUrl: row.pdf_url,
            downloadUrl: row.download_url ?? undefined,
            fileName: row.file_name,
            fileSizeBytes: Number(row.file_size_bytes ?? 0),
            pageCount: row.page_count,
            updatedAt: row.updated_at,
            source: "live",
          }));
          return buildManifestFromEditions(editions);
        }
      }
    } catch {
      // Fall through to local manifest.json
    }
  }

  try {
    const res = await fetch("/data/manifest.json", { cache: "no-store" });
    if (!res.ok) return EMPTY_MANIFEST;
    const data = (await res.json()) as Partial<Manifest>;
    if (!data || !Array.isArray(data.editions)) return EMPTY_MANIFEST;
    return {
      version: data.version ?? 1,
      generatedAt: data.generatedAt ?? new Date().toISOString(),
      totalEditions: data.totalEditions ?? data.editions.length,
      totalPapers: data.totalPapers ?? 0,
      availableDates: Array.isArray(data.availableDates) ? data.availableDates : [],
      languages: Array.isArray(data.languages) ? data.languages : [],
      papers: Array.isArray(data.papers) ? data.papers : [],
      editions: data.editions,
    };
  } catch {
    return EMPTY_MANIFEST;
  }
}

export function mergeCatalogWithManifest(manifest: Manifest): Newspaper[] {
  const editionsBySlug = new Map<string, Edition[]>();
  for (const edition of manifest.editions) {
    const bucket = editionsBySlug.get(edition.paperSlug) ?? [];
    bucket.push(edition);
    editionsBySlug.set(edition.paperSlug, bucket);
  }

  for (const list of editionsBySlug.values()) {
    list.sort((a, b) => b.date.localeCompare(a.date));
  }

  const merged = MOCK_NEWSPAPERS.map((paper) => {
    const liveEditions = editionsBySlug.get(paper.slug) ?? [];
    if (liveEditions.length === 0) {
      return paper;
    }
    const latest = liveEditions[0];
    return {
      ...paper,
      status: "live" as const,
      updatedAt: latest.updatedAt,
      latestDate: latest.date,
      latestPdfUrl: latest.pdfUrl,
      fileSizeBytes: latest.fileSizeBytes,
      pageCount: latest.pageCount ?? paper.estimatedPages,
      editions: liveEditions,
      hasDownloadedPdf: true,
    };
  });

  return merged.sort((a, b) => {
    if (a.hasDownloadedPdf !== b.hasDownloadedPdf) {
      return a.hasDownloadedPdf ? -1 : 1;
    }
    return 0;
  });
}

export function getPaperBySlug(papers: Newspaper[], slug: string): Newspaper | undefined {
  return papers.find((p) => p.slug === slug);
}

export function getArticlesForPaper(paper: Newspaper, category: NewsCategory = "All"): NewsArticle[] {
  const direct = MOCK_ARTICLES.filter((a) => a.paperSlug === paper.slug);
  const pool =
    direct.length > 0
      ? direct
      : MOCK_ARTICLES.filter(
          (a) => a.language === paper.language || paper.categories.includes(a.category)
        ).slice(0, 6);

  if (category === "All") return pool;
  return pool.filter((a) => a.category === category);
}

export function getLanguageCounts(papers: Newspaper[]): Record<Language, number> {
  const counts = {} as Record<Language, number>;
  for (const paper of papers) {
    counts[paper.language] = (counts[paper.language] ?? 0) + 1;
  }
  return counts;
}

export function getAvailableDates(manifest: Manifest, papers: Newspaper[]): string[] {
  const dates = new Set<string>(manifest.availableDates);
  for (const p of papers) {
    if (p.latestDate) dates.add(p.latestDate);
  }
  return Array.from(dates).sort((a, b) => b.localeCompare(a));
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatShortDate(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Updated today";
  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }) + " IST";
}
