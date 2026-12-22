"use client";

import { useMemo, useState } from "react";
import {
  Download,
  FileJson,
  FileText,
  Printer,
  Scissors,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  PRESET_CUTTING_TAGS,
  type ScrapbookCutting,
} from "@/hooks/useLocalScrapbook";

interface LocalScrapbookProps {
  open: boolean;
  onClose: () => void;
  cuttings: ScrapbookCutting[];
  onUpdate: (
    id: string,
    updates: Partial<Pick<ScrapbookCutting, "personalNote" | "tag">>
  ) => void;
  onRemove: (id: string) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function downloadBlob(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function LocalScrapbook({
  open,
  onClose,
  cuttings,
  onUpdate,
  onRemove,
}: LocalScrapbookProps) {
  const [tagFilter, setTagFilter] = useState<string>("All");

  const availableTags = useMemo(() => {
    const set = new Set<string>(PRESET_CUTTING_TAGS);
    for (const c of cuttings) {
      if (c.tag) set.add(c.tag);
    }
    return ["All", ...Array.from(set)];
  }, [cuttings]);

  const visibleCuttings = useMemo(() => {
    if (tagFilter === "All") return cuttings;
    return cuttings.filter((c) => c.tag === tagFilter);
  }, [cuttings, tagFilter]);

  if (!open) return null;

  const exportMarkdown = () => {
    const lines: string[] = [
      "# PressDesk Personal Scrapbook",
      "",
      `Exported: ${new Date().toLocaleString()}`,
      `Total cuttings: ${visibleCuttings.length}`,
      "",
      "---",
      "",
    ];
    for (const c of visibleCuttings) {
      lines.push(`## ${c.headline}`);
      lines.push(
        `**Source:** ${c.sourceName} (${c.language}, p.${c.pageNumber}) · **Date:** ${c.date} · **Category:** ${c.category} · **Tag:** ${c.tag}`
      );
      lines.push("");
      lines.push(c.summary);
      if (c.personalNote.trim()) {
        lines.push("");
        lines.push(`> **My Note:** ${c.personalNote.trim()}`);
      }
      lines.push("");
      lines.push("---");
      lines.push("");
    }
    downloadBlob(
      lines.join("\n"),
      `pressdesk-scrapbook-${new Date().toISOString().slice(0, 10)}.md`,
      "text/markdown;charset=utf-8"
    );
  };

  const exportJson = () => {
    downloadBlob(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          count: visibleCuttings.length,
          cuttings: visibleCuttings,
        },
        null,
        2
      ),
      `pressdesk-scrapbook-${new Date().toISOString().slice(0, 10)}.json`,
      "application/json;charset=utf-8"
    );
  };

  const exportPrintablePdf = () => {
    const itemsHtml = visibleCuttings
      .map(
        (c) => `
        <article class="cutting">
          <div class="eyebrow">
            ${escapeHtml(c.tag)} · ${escapeHtml(c.category)} · ${escapeHtml(c.sourceName)} (${escapeHtml(c.language)}, p.${c.pageNumber}) · ${escapeHtml(c.date)}
          </div>
          <h2>${escapeHtml(c.headline)}</h2>
          <p>${escapeHtml(c.summary)}</p>
          ${
            c.personalNote.trim()
              ? `<div class="note"><strong>Personal Note:</strong> ${escapeHtml(c.personalNote)}</div>`
              : ""
          }
        </article>`
      )
      .join("\n");

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>PressDesk Scrapbook - ${escapeHtml(new Date().toISOString().slice(0, 10))}</title>
  <style>
    @page { margin: 16mm; }
    * { box-sizing: border-box; }
    body {
      font-family: Georgia, "Times New Roman", serif;
      max-width: 780px;
      margin: 0 auto;
      padding: 12px 0;
      color: #0f172a;
      background: #ffffff;
    }
    h1 { font-size: 24px; margin: 0 0 6px; color: #0f172a; }
    .meta {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 12px;
      color: #64748b;
      margin-bottom: 22px;
      padding-bottom: 12px;
      border-bottom: 2px solid #14202e;
    }
    .cutting {
      margin-bottom: 20px;
      padding-bottom: 16px;
      border-bottom: 1px solid #cbd5e1;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .eyebrow {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 10px;
      font-weight: 600;
      color: #475569;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-bottom: 5px;
    }
    h2 { font-size: 17px; line-height: 1.35; margin: 0 0 8px; color: #0f172a; }
    p { font-size: 13px; line-height: 1.55; margin: 0 0 8px; color: #334155; }
    .note {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #f8fafc;
      border-left: 3px solid #14202e;
      padding: 8px 12px;
      font-size: 12px;
      color: #1e293b;
      margin-top: 8px;
    }
  </style>
</head>
<body>
  <h1>PressDesk Personal Scrapbook</h1>
  <div class="meta">Exported ${escapeHtml(new Date().toLocaleString())} · ${visibleCuttings.length} cutting(s)</div>
  ${itemsHtml}
</body>
</html>`;

    // Hidden same-origin iframe avoids popup blockers and noopener returning null
    const existingFrame = document.getElementById("pressdesk-scrapbook-print-frame");
    if (existingFrame) existingFrame.remove();

    const iframe = document.createElement("iframe");
    iframe.id = "pressdesk-scrapbook-print-frame";
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentDocument ?? iframe.contentWindow?.document;
    const frameWin = iframe.contentWindow;
    if (!frameDoc || !frameWin) {
      iframe.remove();
      window.print();
      return;
    }

    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();

    window.setTimeout(() => {
      try {
        frameWin.focus();
        frameWin.print();
      } finally {
        window.setTimeout(() => {
          iframe.remove();
        }, 1000);
      }
    }, 250);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="My Local Scrapbook"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-[var(--ink-border)] bg-[var(--paper-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--ink-border)] px-5 py-4">
          <div className="flex items-center gap-2">
            <Scissors className="h-4 w-4 text-[var(--accent-vermilion)]" />
            <h2 className="font-editorial text-lg font-bold text-[var(--ink-primary)]">
              My Scrapbook ({cuttings.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scrapbook drawer"
            className="rounded-lg border border-[var(--ink-border)] p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--paper-subtle)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Privacy Note */}
        <div className="flex items-center gap-2 border-b border-[var(--ink-border)] bg-emerald-50/60 px-5 py-2 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          <span>Stored privately on your device only — not uploaded to our servers.</span>
        </div>

        {/* Export Controls */}
        {visibleCuttings.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--ink-border)] px-5 py-3">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-secondary)]">
              <Download className="h-3 w-3" />
              Export:
            </span>
            <button
              type="button"
              onClick={exportPrintablePdf}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--paper-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
            >
              <Printer className="h-3 w-3" />
              PDF
            </button>
            <button
              type="button"
              onClick={exportMarkdown}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--paper-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
            >
              <FileText className="h-3 w-3" />
              Markdown
            </button>
            <button
              type="button"
              onClick={exportJson}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--paper-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
            >
              <FileJson className="h-3 w-3" />
              JSON
            </button>
          </div>
        )}

        {/* Tag Filters */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-b border-[var(--ink-border)] px-5 py-2.5">
          {availableTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setTagFilter(tag)}
              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                tagFilter === tag
                  ? "border-[#14202e] bg-[#14202e] text-[#f6f3ed] dark:border-[#5b93d6] dark:bg-[#5b93d6] dark:text-[#0f141b]"
                  : "border-[var(--ink-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {tag}
            </button>
          ))}
        </div>

        {/* Cuttings List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {visibleCuttings.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--ink-border)] py-14 text-center px-4">
              <Scissors className="h-8 w-8 text-[var(--ink-secondary)]/50" />
              <p className="mt-2.5 text-sm font-semibold text-[var(--ink-primary)]">
                No cuttings saved yet
              </p>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                Click <strong>Clip</strong> on any story card (or press <kbd className="rounded border px-1">S</kbd>) to save it privately here.
              </p>
            </div>
          ) : (
            visibleCuttings.map((cutting) => (
              <div
                key={cutting.id}
                className="rounded-xl border border-[var(--ink-border)] bg-[var(--paper-bg)] p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                    {cutting.category} · {cutting.sourceName} ({cutting.language}, p.{cutting.pageNumber})
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemove(cutting.id)}
                    aria-label={`Delete cutting ${cutting.headline}`}
                    className="rounded p-1 text-[var(--ink-secondary)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <h3 className="font-editorial text-sm font-bold leading-snug text-[var(--ink-primary)]">
                  {cutting.headline}
                </h3>
                <p className="line-clamp-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {cutting.summary}
                </p>

                <div className="grid grid-cols-1 gap-2 pt-1">
                  <select
                    value={cutting.tag}
                    onChange={(e) => onUpdate(cutting.id, { tag: e.target.value })}
                    aria-label="Cutting tag"
                    className="h-8 rounded-md border border-[var(--ink-border)] bg-[var(--paper-surface)] px-2 text-xs font-medium text-[var(--ink-primary)] focus:border-[var(--accent-press)] focus:outline-none"
                  >
                    {PRESET_CUTTING_TAGS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                    {!PRESET_CUTTING_TAGS.includes(cutting.tag) && (
                      <option value={cutting.tag}>{cutting.tag}</option>
                    )}
                  </select>

                  <textarea
                    value={cutting.personalNote}
                    onChange={(e) =>
                      onUpdate(cutting.id, { personalNote: e.target.value })
                    }
                    placeholder="Add a personal note…"
                    rows={2}
                    className="w-full rounded-md border border-[var(--ink-border)] bg-[var(--paper-surface)] p-2 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/70 focus:border-[var(--accent-press)] focus:outline-none"
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
