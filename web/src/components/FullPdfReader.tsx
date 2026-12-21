"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileWarning,
  Maximize2,
  Minimize2,
  Terminal,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { formatFileSize, formatShortDate } from "@/lib/data";
import type { Edition, Newspaper } from "@/types/epaper";

interface FullPdfReaderProps {
  paper: Newspaper;
}

export function FullPdfReader({ paper }: FullPdfReaderProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [selectedEditionId, setSelectedEditionId] = useState<string>(
    paper.editions[0]?.id ?? ""
  );
  const [page, setPage] = useState<number>(1);
  const [zoom, setZoom] = useState<number>(100);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const activeEdition: Edition | undefined =
    paper.editions.find((e) => e.id === selectedEditionId) ?? paper.editions[0];

  const totalPages = activeEdition?.pageCount ?? paper.pageCount ?? paper.estimatedPages;

  useEffect(() => {
    setSelectedEditionId(paper.editions[0]?.id ?? "");
    setPage(1);
  }, [paper.slug, paper.editions]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be blocked by browser policy
    }
  };

  const isGoogleDrivePreview = Boolean(
    activeEdition && activeEdition.pdfUrl.includes("drive.google.com/")
  );

  const pdfViewerSrc = activeEdition
    ? isGoogleDrivePreview
      ? activeEdition.pdfUrl
      : `${activeEdition.pdfUrl}#page=${page}&zoom=${zoom}`
    : "";

  const downloadHref = activeEdition
    ? activeEdition.downloadUrl || activeEdition.pdfUrl
    : "";

  const clampPage = (value: number) => Math.max(1, Math.min(totalPages, value));

  return (
    <div
      ref={containerRef}
      className="flex flex-col overflow-hidden rounded-xl border border-[var(--ink-border)] bg-[var(--paper-surface)] shadow-sm"
    >
      {/* Reader Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ink-border)] bg-[var(--paper-subtle)] px-3 py-2.5 sm:px-4">
        {/* Left: Archive date selector */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[var(--ink-secondary)] hidden sm:inline">
            Edition:
          </span>
          {paper.editions.length > 0 ? (
            <select
              value={activeEdition?.id ?? ""}
              onChange={(e) => {
                setSelectedEditionId(e.target.value);
                setPage(1);
              }}
              aria-label="Select archive edition date"
              className="h-8 rounded-md border border-[var(--ink-border)] bg-[var(--paper-surface)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-press)] focus:outline-none"
            >
              {paper.editions.map((ed) => (
                <option key={ed.id} value={ed.id}>
                  {formatShortDate(ed.date)} ({formatFileSize(ed.fileSizeBytes)})
                </option>
              ))}
            </select>
          ) : (
            <span className="rounded-md border border-[var(--ink-border)] bg-[var(--paper-surface)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)]">
              {formatShortDate(paper.latestDate)} · Awaiting Harvest
            </span>
          )}
        </div>

        {/* Center: Page Navigation */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPage((p) => clampPage(p - 1))}
            disabled={page <= 1}
            aria-label="Previous page"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--ink-border)] bg-[var(--paper-surface)] text-[var(--ink-primary)] hover:bg-[var(--paper-bg)] disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-1 text-xs font-medium text-[var(--ink-secondary)]">
            <input
              type="number"
              min={1}
              max={totalPages}
              value={page}
              onChange={(e) => {
                const parsed = Number.parseInt(e.target.value, 10);
                if (!Number.isNaN(parsed)) setPage(clampPage(parsed));
              }}
              aria-label="Current page number"
              className="h-8 w-12 rounded-md border border-[var(--ink-border)] bg-[var(--paper-surface)] text-center text-xs font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-press)] focus:outline-none"
            />
            <span>/ {totalPages}</span>
          </div>
          <button
            type="button"
            onClick={() => setPage((p) => clampPage(p + 1))}
            disabled={page >= totalPages}
            aria-label="Next page"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--ink-border)] bg-[var(--paper-surface)] text-[var(--ink-primary)] hover:bg-[var(--paper-bg)] disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Right: Zoom + Fullscreen + Download */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(75, z - 25))}
            disabled={zoom <= 75}
            aria-label="Zoom out"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--ink-border)] bg-[var(--paper-surface)] text-[var(--ink-primary)] hover:bg-[var(--paper-bg)] disabled:opacity-40"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[44px] text-center text-xs font-semibold text-[var(--ink-primary)]">
            {zoom}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(175, z + 25))}
            disabled={zoom >= 175}
            aria-label="Zoom in"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--ink-border)] bg-[var(--paper-surface)] text-[var(--ink-primary)] hover:bg-[var(--paper-bg)] disabled:opacity-40"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--ink-border)] bg-[var(--paper-surface)] text-[var(--ink-primary)] hover:bg-[var(--paper-bg)]"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>

          {activeEdition && (
            <>
              <a
                href={isGoogleDrivePreview ? activeEdition.pdfUrl.replace("/preview", "/view") : activeEdition.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Open PDF in new tab"
                aria-label="Open PDF in new tab"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--ink-border)] bg-[var(--paper-surface)] text-[var(--ink-primary)] hover:bg-[var(--paper-bg)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <a
                href={downloadHref}
                target={isGoogleDrivePreview ? "_blank" : undefined}
                rel={isGoogleDrivePreview ? "noopener noreferrer" : undefined}
                download={isGoogleDrivePreview ? undefined : activeEdition.fileName}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#14202e] px-3 text-xs font-semibold text-[#f6f3ed] hover:bg-[#1e3a5f] dark:bg-[#5b93d6] dark:text-[#0f141b]"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Download PDF</span>
              </a>
            </>
          )}
        </div>
      </div>

      {/* Viewer Surface */}
      {activeEdition ? (
        <div
          className={`relative w-full bg-[#2a2f36] ${
            isFullscreen ? "flex-1 min-h-0" : "h-[78vh] min-h-[540px]"
          }`}
        >
          <iframe
            key={isGoogleDrivePreview ? activeEdition.id : `${activeEdition.id}-${page}-${zoom}`}
            src={pdfViewerSrc}
            title={`${paper.name} ePaper PDF (${activeEdition.date})`}
            allow="autoplay; fullscreen"
            className="h-full w-full border-0"
          />
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center px-6 py-14 text-center bg-[var(--paper-bg)]">
          <div
            className="w-full max-w-lg rounded-xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-6 shadow-md transition-transform"
            style={{ transform: `scale(${Math.min(1.08, zoom / 100)})` }}
          >
            <div className="border-b-2 border-[var(--ink-primary)] pb-3 text-center">
              <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--ink-secondary)]">
                {paper.language} · {paper.cityFocus} · Est. {paper.foundedYear}
              </div>
              <h3 className="mt-1 font-editorial text-2xl font-bold text-[var(--ink-primary)]">
                {paper.name}
              </h3>
              <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--ink-secondary)]">
                <span>Page {page} of {totalPages}</span>
                <span>{formatShortDate(paper.latestDate)}</span>
              </div>
            </div>

            <div className="my-5 flex flex-col items-center gap-2 rounded-lg border border-dashed border-[var(--ink-border)] bg-[var(--paper-bg)] p-5">
              <FileWarning className="h-7 w-7 text-amber-600" />
              <p className="text-sm font-semibold text-[var(--ink-primary)]">
                No downloaded PDF yet for this edition
              </p>
              <p className="max-w-sm text-xs leading-relaxed text-[var(--ink-secondary)]">
                Run the Python harvester bot to download the complete print PDF directly
                into <code>web/public/downloads/{paper.language}/{paper.name}/</code> and
                auto-update <code>manifest.json</code>.
              </p>
            </div>

            <div className="rounded-lg bg-[#14202e] p-3 text-left font-mono text-xs text-[#e5e9f0]">
              <div className="mb-1 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
                <Terminal className="h-3 w-3" />
                Harvest this edition
              </div>
              <code>cd bot &amp;&amp; python main.py --paper {paper.slug}</code>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
