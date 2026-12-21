"use client";

import { ChevronLeft, ChevronRight, Globe2, Star, X } from "lucide-react";
import { ALL_LANGUAGES } from "@/data/mockNews";
import type { Language } from "@/types/epaper";

export type LanguageFilter = "All" | "Favorites" | Language;

interface LanguageSidebarProps {
  selected: LanguageFilter;
  onSelect: (filter: LanguageFilter) => void;
  languageCounts: Record<Language, number>;
  totalCount: number;
  favoritesCount: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function SidebarContent({
  selected,
  onSelect,
  languageCounts,
  totalCount,
  favoritesCount,
  collapsed,
  onToggleCollapse,
  onCloseMobile,
  isMobile = false,
}: Omit<LanguageSidebarProps, "mobileOpen"> & { isMobile?: boolean }) {
  const handleSelect = (filter: LanguageFilter) => {
    onSelect(filter);
    if (isMobile) onCloseMobile();
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-[var(--ink-border)] px-3 py-3">
        {!collapsed || isMobile ? (
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
            Editions &amp; Languages
          </span>
        ) : null}

        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close languages sidebar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--ink-secondary)] hover:bg-[var(--paper-subtle)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--ink-secondary)] hover:bg-[var(--paper-subtle)] hover:text-[var(--ink-primary)]"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto p-2 space-y-1" aria-label="Language filters">
        {/* All Papers */}
        <button
          type="button"
          onClick={() => handleSelect("All")}
          title="All Languages"
          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
            selected === "All"
              ? "bg-[#14202e] text-[#f6f3ed] dark:bg-[#5b93d6] dark:text-[#0f141b]"
              : "text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
          }`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Globe2 className="h-4 w-4 shrink-0" />
            {(!collapsed || isMobile) && <span className="truncate">All Languages</span>}
          </span>
          {(!collapsed || isMobile) && (
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                selected === "All"
                  ? "bg-white/20 text-inherit"
                  : "bg-[var(--paper-subtle)] text-[var(--ink-secondary)]"
              }`}
            >
              {totalCount}
            </span>
          )}
        </button>

        {/* Favorites */}
        <button
          type="button"
          onClick={() => handleSelect("Favorites")}
          title="Favorites"
          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
            selected === "Favorites"
              ? "bg-amber-600 text-white"
              : "text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
          }`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Star
              className={`h-4 w-4 shrink-0 ${
                selected === "Favorites" ? "fill-white" : "text-amber-500"
              }`}
            />
            {(!collapsed || isMobile) && <span className="truncate">Favorites</span>}
          </span>
          {(!collapsed || isMobile) && (
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                selected === "Favorites"
                  ? "bg-white/25 text-white"
                  : "bg-[var(--paper-subtle)] text-[var(--ink-secondary)]"
              }`}
            >
              {favoritesCount}
            </span>
          )}
        </button>

        <div className="my-2 border-t border-[var(--ink-border)]" />

        {ALL_LANGUAGES.map((lang) => {
          const count = languageCounts[lang] ?? 0;
          const active = selected === lang;
          return (
            <button
              key={lang}
              type="button"
              onClick={() => handleSelect(lang)}
              title={`${lang} (${count})`}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm transition-colors ${
                active
                  ? "bg-[var(--accent-press)]/12 font-semibold text-[var(--accent-press)]"
                  : "text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-bold uppercase ${
                    active
                      ? "bg-[var(--accent-press)] text-white dark:text-[#0f141b]"
                      : "bg-[var(--paper-subtle)] text-[var(--ink-secondary)]"
                  }`}
                >
                  {lang.slice(0, 2)}
                </span>
                {(!collapsed || isMobile) && <span className="truncate">{lang}</span>}
              </span>
              {(!collapsed || isMobile) && (
                <span className="text-xs font-medium text-[var(--ink-secondary)]">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export function LanguageSidebar(props: LanguageSidebarProps) {
  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 border-r border-[var(--ink-border)] bg-[var(--paper-surface)] transition-[width] duration-200 ${
          props.collapsed ? "w-[68px]" : "w-[248px]"
        }`}
      >
        <div className="sticky top-[61px] h-[calc(100vh-61px)]">
          <SidebarContent {...props} />
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {props.mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={props.onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-72 max-w-[82vw] border-r border-[var(--ink-border)] bg-[var(--paper-surface)] shadow-2xl">
            <SidebarContent {...props} collapsed={false} isMobile />
          </aside>
        </div>
      )}
    </>
  );
}
