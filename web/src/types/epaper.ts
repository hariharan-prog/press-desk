export type ViewMode = "epaper" | "online" | "pulse";

export type Language =
  | "English"
  | "Hindi"
  | "Tamil"
  | "Telugu"
  | "Malayalam"
  | "Kannada"
  | "Marathi"
  | "Bengali"
  | "Gujarati"
  | "Punjabi"
  | "Odia"
  | "Assamese"
  | "Urdu";

export type NewsCategory =
  | "All"
  | "Politics"
  | "Business"
  | "Sports"
  | "Cinema"
  | "Tech"
  | "Editorial"
  | "National"
  | "World";

export type EditionStatus = "live" | "scheduled" | "archive" | "preview";

export interface Edition {
  id: string;
  paperSlug: string;
  paperName: string;
  language: Language;
  date: string; // YYYY-MM-DD
  pdfUrl: string;
  downloadUrl?: string;
  fileName: string;
  fileSizeBytes: number;
  pageCount: number | null;
  updatedAt: string; // ISO string
  source: "live" | "mock";
}

export interface ManifestPaperSummary {
  slug: string;
  name: string;
  language: string;
  latestDate: string;
  latestPdfUrl: string;
  editionCount: number;
  dates: string[];
}

export interface Manifest {
  version: number;
  generatedAt: string;
  totalEditions: number;
  totalPapers: number;
  availableDates: string[];
  languages: string[];
  papers: ManifestPaperSummary[];
  editions: Edition[];
}

export interface Newspaper {
  slug: string;
  name: string;
  shortCode: string;
  language: Language;
  cityFocus: string;
  accentColor: string;
  tagline: string;
  foundedYear: number;
  editionTimeIst: string;
  estimatedPages: number;
  status: EditionStatus;
  updatedAt: string;
  latestDate: string;
  latestPdfUrl: string | null;
  fileSizeBytes: number | null;
  pageCount: number | null;
  editions: Edition[];
  hasDownloadedPdf: boolean;
  categories: Exclude<NewsCategory, "All">[];
}

export interface NewsArticle {
  id: string;
  paperSlug: string;
  paperName: string;
  language: Language;
  category: Exclude<NewsCategory, "All">;
  title: string;
  summary: string;
  author: string;
  publishedAt: string; // ISO string
  readTimeMinutes: number;
  editionDate: string; // YYYY-MM-DD
  isLead?: boolean;
  tags: string[];
}
