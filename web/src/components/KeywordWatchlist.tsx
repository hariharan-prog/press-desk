"use client";

import { useEffect, useState } from "react";
import { Plus, Star, X } from "lucide-react";

interface KeywordWatchlistProps {
  open: boolean;
  onClose: () => void;
  keywords: string[];
  onSave: (nextKeywords: string[]) => void;
}

export function KeywordWatchlist({
  open,
  onClose,
  keywords,
  onSave,
}: KeywordWatchlistProps) {
  const [draftKeywords, setDraftKeywords] = useState<string[]>(keywords);
  const [inputValue, setInputValue] = useState("");

  useEffect(() => {
    if (open) {
      setDraftKeywords(keywords);
      setInputValue("");
    }
  }, [open, keywords]);

  if (!open) return null;

  const addDraftKeyword = () => {
    const trimmed = inputValue.trim();
    if (!trimmed) return;
    if (draftKeywords.some((k) => k.toLowerCase() === trimmed.toLowerCase())) {
      setInputValue("");
      return;
    }
    setDraftKeywords((prev) => [...prev, trimmed]);
    setInputValue("");
  };

  const removeDraftKeyword = (target: string) => {
    setDraftKeywords((prev) => prev.filter((k) => k !== target));
  };

  const handleSave = () => {
    onSave(draftKeywords);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="My Keyword Watchlist"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5">
              <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
              <h2 className="font-editorial text-lg font-bold text-[var(--ink-primary)]">
                My Keyword Watchlist
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Stories matching these topics get highlighted automatically with a Watchlist badge.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close watchlist modal"
            className="rounded-lg border border-[var(--ink-border)] p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--paper-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addDraftKeyword();
              }
            }}
            placeholder="e.g., ISRO, AI, TNPSC, Nifty, Budget"
            className="h-9 flex-1 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-3 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-press)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-press)]/20"
          />
          <button
            type="button"
            onClick={addDraftKeyword}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </div>

        <div className="min-h-[64px] rounded-xl border border-[var(--ink-border)] bg-[var(--paper-bg)] p-3">
          {draftKeywords.length === 0 ? (
            <p className="text-xs text-[var(--ink-secondary)]">
              No watchlist topics added yet. Try adding <strong>ISRO</strong>, <strong>AI</strong>, or <strong>Budget</strong>.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {draftKeywords.map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200"
                >
                  {kw}
                  <button
                    type="button"
                    onClick={() => removeDraftKeyword(kw)}
                    aria-label={`Remove ${kw}`}
                    className="rounded-full p-0.5 hover:bg-amber-200/60 dark:hover:bg-amber-900"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-[var(--ink-border)] px-4 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="h-9 rounded-lg bg-[#14202e] px-4 text-xs font-semibold text-[#f6f3ed] hover:bg-[#1e3a5f] dark:bg-[#5b93d6] dark:text-[#0f141b]"
          >
            Save Watchlist
          </button>
        </div>
      </div>
    </div>
  );
}
