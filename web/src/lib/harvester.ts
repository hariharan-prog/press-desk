export interface PaperTarget {
  slug: string;
  name: string;
  language: string;
  path: string;
}

const BASE_URL = "https://dailyepaper.in";

export const PAPERS: PaperTarget[] = [
  // English (5)
  { slug: "business-standard", name: "Business Standard", language: "English", path: "business-standard-epaper-feb-2026" },
  { slug: "deccan-herald", name: "Deccan Herald", language: "English", path: "deccan-herald-epaper-feb-2026" },
  { slug: "hindustan-times", name: "Hindustan Times", language: "English", path: "hindustan-times-epaper-download-2026" },
  { slug: "economic-times", name: "The Economic Times", language: "English", path: "economic-times-newspaper-today-2026" },
  { slug: "times-of-india", name: "The Times of India", language: "English", path: "times-of-india-epaper-pdf-free-download-2026" },
  // Hindi (5)
  { slug: "amar-ujala", name: "Amar Ujala", language: "Hindi", path: "amar-ujala-newspaper-free-download-2026" },
  { slug: "dainik-bhaskar", name: "Dainik Bhaskar", language: "Hindi", path: "dainik-bhaskar-epaper-free-downlaod-2026" },
  { slug: "dainik-jagran", name: "Dainik Jagran", language: "Hindi", path: "dainik-jagran-newspaper-free-download-2026" },
  { slug: "hindustan-hindi", name: "Hindustan Hindi", language: "Hindi", path: "hindustan-epaper-2025" },
  { slug: "navbharat-times", name: "Navbharat Times", language: "Hindi", path: "navbharat-times-epaper-free-download-2026" },
  // Tamil (4)
  { slug: "dina-thanthi", name: "Dina Thanthi", language: "Tamil", path: "daily-thanthi-epaper-pdf" },
  { slug: "dinakaran", name: "Dinakaran", language: "Tamil", path: "dinakaran-epaper-free-download-2026" },
  { slug: "dinamani", name: "Dinamani", language: "Tamil", path: "dinamani-epaper-free-download-2026" },
  { slug: "the-hindu-tamil", name: "Hindu Tamil Thisai", language: "Tamil", path: "the-hindu-tamil-epaper-free-download-2026" },
  // Telugu (5)
  { slug: "andhra-jyothy", name: "Andhra Jyothy", language: "Telugu", path: "andhra-jyothi-epaper-free-download-2026" },
  { slug: "eenadu", name: "Eenadu", language: "Telugu", path: "eenadu-epaper-free-download-2026" },
  { slug: "namasthe-telangana", name: "Namasthe Telangana", language: "Telugu", path: "namasthe-telangana-epaper-free-download-2026" },
  { slug: "sakshi", name: "Sakshi", language: "Telugu", path: "sakshi-epaper-free-download-2026" },
  { slug: "visalaandhra", name: "Visalaandhra", language: "Telugu", path: "visalaandhra-epaper-free-download-2026" },
  // Malayalam (5)
  { slug: "chandrika", name: "Chandrika", language: "Malayalam", path: "chandrika-epaper-free-download-2026" },
  { slug: "janmabhumi", name: "Janmabhumi", language: "Malayalam", path: "janmabhumi-epaper-free-download-2026" },
  { slug: "madhyamam", name: "Madhyamam", language: "Malayalam", path: "madhyamam-epaper-free-download-2026" },
  { slug: "malayala-manorama", name: "Malayala Manorama", language: "Malayalam", path: "malayala-manorama-epaper-today-download-2026" },
  { slug: "suprabhaatham", name: "Suprabhaatham", language: "Malayalam", path: "suprabhaatham-epaper-free-download-2026" },
  // Kannada (5)
  { slug: "kannada-prabha", name: "Kannada Prabha", language: "Kannada", path: "kannada-prabha-epaper-free-download-2026" },
  { slug: "prajavani", name: "Prajavani", language: "Kannada", path: "prajavani-epaper-free-download-2026" },
  { slug: "udayavani", name: "Udayavani", language: "Kannada", path: "udayavani-epaper-free-download-2026" },
  { slug: "vartha-bharati", name: "Vartha Bharati", language: "Kannada", path: "vartha-bharati-epaper-free-download-2026" },
  { slug: "vijaya-karnataka", name: "Vijaya Karnataka", language: "Kannada", path: "vijay-karnataka-epaper-free-download-2026" },
  // Marathi (5)
  { slug: "divya-marathi", name: "Divya Marathi", language: "Marathi", path: "divya-marathi-epaper-free-download-2026" },
  { slug: "lokmat", name: "Lokmat", language: "Marathi", path: "lokmat-epaper-download-2026" },
  { slug: "loksatta", name: "Loksatta", language: "Marathi", path: "loksatta-newspaper-free-download-2026" },
  { slug: "maharashtra-times", name: "Maharashtra Times", language: "Marathi", path: "maharashtra-times-epaper-free-download-2026" },
  { slug: "pudhari", name: "Pudhari", language: "Marathi", path: "pudhari-epaper-free-download-2026" },
  // Bengali (3)
  { slug: "anandabazar-patrika", name: "Anandabazar Patrika", language: "Bengali", path: "anandabazar-patrika-epaper-free-download-2026" },
  { slug: "ei-samay", name: "Ei Samay", language: "Bengali", path: "ei-samay-epaper-free-download-2026" },
  { slug: "sangbad-pratidin", name: "Sangbad Pratidin", language: "Bengali", path: "sangbad-pratidin-epaper-free-download-2026" },
  // Gujarati (4)
  { slug: "divya-bhaskar", name: "Divya Bhaskar", language: "Gujarati", path: "divya-bhaskar-epaper-today-download-2026" },
  { slug: "gujarat-samachar", name: "Gujarat Samachar", language: "Gujarati", path: "gujarat-samachar-epaper-free-download-2026" },
  { slug: "navgujarat-samay", name: "NavGujarat Samay", language: "Gujarati", path: "navgujarat-samay-epaper-free-download-2026" },
  { slug: "sandesh", name: "Sandesh", language: "Gujarati", path: "sandesh-epaper-free-download-2026" },
  // Punjabi (3)
  { slug: "ajit", name: "Ajit", language: "Punjabi", path: "ajit-punjabi-epaper-pdf-free-download-2026" },
  { slug: "jag-bani", name: "Jag Bani", language: "Punjabi", path: "jagbani-epaper-free-download-2026" },
  { slug: "punjabi-jagran", name: "Punjabi Jagran", language: "Punjabi", path: "punjabi-jagran-epaper-free-download-2026" },
  // Odia (4)
  { slug: "pragativadi", name: "Pragativadi", language: "Odia", path: "pragativadi-epaper-free-download-2026" },
  { slug: "prameya", name: "Prameya", language: "Odia", path: "prameya-epaper-free-download-2026" },
  { slug: "samaja", name: "Samaja", language: "Odia", path: "the-samaja-epaper-free-download-2026" },
  { slug: "sambad", name: "Sambad", language: "Odia", path: "sambad-epaper-free-download-2026" },
  // Assamese (2)
  { slug: "asomiya-pratidin", name: "Asomiya Pratidin", language: "Assamese", path: "asomiya-pratidin-epaper-free-download-2026" },
  { slug: "dainik-janambhumi", name: "Dainik Janambhumi", language: "Assamese", path: "dainik-janambhumi-epaper-free-download-2026" },
  // Urdu (2)
  { slug: "inquilab", name: "Inquilab", language: "Urdu", path: "inquilab-epaper-free-download-2026" },
  { slug: "siasat-daily", name: "Siasat Daily", language: "Urdu", path: "siasat-daily-epaper-free-download-2026" },
];

const MONTHS: Record<string, string> = {
  jan: "01", january: "01",
  feb: "02", february: "02",
  mar: "03", march: "03",
  apr: "04", april: "04",
  may: "05",
  jun: "06", june: "06",
  jul: "07", july: "07",
  aug: "08", august: "08",
  sep: "09", sept: "09", september: "09",
  oct: "10", october: "10",
  nov: "11", november: "11",
  dec: "12", december: "12",
};

function parseDate(text: string): string | null {
  const iso = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (iso) return iso[1];

  const named = text.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})\b/);
  if (named) {
    const day = named[1].padStart(2, "0");
    const month = MONTHS[named[2].toLowerCase()];
    const year = named[3];
    if (month) return `${year}-${month}-${day}`;
  }
  return null;
}

export function getTodayIst(): string {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

export interface ScrapedRow {
  id: string;
  paper_slug: string;
  paper_name: string;
  language: string;
  edition_date: string;
  pdf_url: string;
  download_url: string;
  drive_id: string;
  file_name: string;
  file_size_bytes: number;
  page_count: number | null;
  updated_at: string;
}

interface ScrapeOutcome {
  row: ScrapedRow | null;
  error?: string;
}

async function scrapePaper(paper: PaperTarget, todayIst: string): Promise<ScrapeOutcome> {
  const url = `${BASE_URL}/${paper.path}/`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; PressDeskCloudHarvester/1.0)",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return { row: null, error: `${paper.slug}:http_${res.status}` };
    const html = await res.text();

    const contentStart = html.indexOf("entry-content");
    const body = contentStart >= 0 ? html.slice(contentStart) : html;

    const driveRegex = /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{15,})/g;
    let bestDate = "";
    let bestDriveId = "";
    let match: RegExpExecArray | null;

    while ((match = driveRegex.exec(body)) !== null) {
      const driveId = match[1];
      const snippetStart = Math.max(0, match.index - 220);
      const snippet = body
        .slice(snippetStart, match.index + 80)
        .replace(/<[^>]+>/g, " ");
      const parsedDate = parseDate(snippet);
      if (!parsedDate) continue;

      if (parsedDate === todayIst) {
        bestDate = parsedDate;
        bestDriveId = driveId;
        break;
      }
      if (parsedDate > bestDate) {
        bestDate = parsedDate;
        bestDriveId = driveId;
      }
    }

    if (!bestDriveId || !bestDate) {
      return { row: null, error: `${paper.slug}:no_link` };
    }

    return {
      row: {
        id: `${paper.slug}-${bestDate}`,
        paper_slug: paper.slug,
        paper_name: paper.name,
        language: paper.language,
        edition_date: bestDate,
        pdf_url: `https://drive.google.com/file/d/${bestDriveId}/preview`,
        download_url: `https://drive.google.com/uc?export=download&id=${bestDriveId}`,
        drive_id: bestDriveId,
        file_name: `${paper.name}_${bestDate}.pdf`,
        file_size_bytes: 0,
        page_count: null,
        updated_at: new Date().toISOString(),
      },
    };
  } catch (err) {
    const label = err instanceof Error ? err.name : "error";
    return { row: null, error: `${paper.slug}:${label}` };
  } finally {
    clearTimeout(timer);
  }
}

export interface HarvestResult {
  todayIst: string;
  scraped: number;
  todayCount: number;
  duplicatesSkipped: number;
  failedCount: number;
  failedSample: string[];
  elapsedMs: number;
  skippedSync?: boolean;
  sync: unknown;
}

export async function runHarvest(): Promise<HarvestResult> {
  const startedAt = Date.now();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const syncToken = process.env.HARVEST_SYNC_TOKEN?.trim();

  if (!supabaseUrl || !supabaseKey || !syncToken) {
    throw new Error("Missing Supabase or HARVEST_SYNC_TOKEN environment variables.");
  }

  const todayIst = getTodayIst();
  const seenDriveIds = new Set<string>();
  const rows: ScrapedRow[] = [];
  const errors: string[] = [];
  let duplicatesSkipped = 0;

  // 4 batches of 13 papers -> worst case ~28s with 7s per-paper timeout
  const BATCH_SIZE = 13;
  for (let i = 0; i < PAPERS.length; i += BATCH_SIZE) {
    const batch = PAPERS.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(batch.map((p) => scrapePaper(p, todayIst)));
    for (const outcome of results) {
      if (!outcome.row) {
        if (outcome.error) errors.push(outcome.error);
        continue;
      }
      if (seenDriveIds.has(outcome.row.drive_id)) {
        duplicatesSkipped += 1;
        continue;
      }
      seenDriveIds.add(outcome.row.drive_id);
      rows.push(outcome.row);
    }
  }

  // Never prune existing editions if scraping temporarily returned zero rows
  if (rows.length === 0) {
    return {
      todayIst,
      scraped: 0,
      todayCount: 0,
      duplicatesSkipped,
      failedCount: errors.length,
      failedSample: errors.slice(0, 10),
      elapsedMs: Date.now() - startedAt,
      skippedSync: true,
      sync: null,
    };
  }

  const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/sync_daily_editions`, {
    method: "POST",
    headers: {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      p_token: syncToken,
      p_rows: rows,
      p_keep_days: 2,
    }),
    cache: "no-store",
  });

  if (!rpcRes.ok) {
    const text = await rpcRes.text();
    throw new Error(`Supabase sync failed (${rpcRes.status}): ${text.slice(0, 300)}`);
  }

  const sync = await rpcRes.json();
  const todayCount = rows.filter((r) => r.edition_date === todayIst).length;

  return {
    todayIst,
    scraped: rows.length,
    todayCount,
    duplicatesSkipped,
    failedCount: errors.length,
    failedSample: errors.slice(0, 10),
    elapsedMs: Date.now() - startedAt,
    sync,
  };
}
