"use client";

import Link from "next/link";
import { Activity, Newspaper, Sparkles, Zap } from "lucide-react";
import type { ViewMode } from "@/types/epaper";

interface MobileBottomNavProps {
  activeTab: ViewMode | "smart-news";
  onModeSelect?: (mode: ViewMode) => void;
  smartNewsHref?: string;
}

interface NavItem {
  id: ViewMode | "smart-news";
  label: string;
  icon: typeof Newspaper;
  href?: string;
}

export function MobileBottomNav({
  activeTab,
  onModeSelect,
  smartNewsHref = "/smart-news/home",
}: MobileBottomNavProps) {
  const items: NavItem[] = [
    { id: "epaper", label: "ePaper", icon: Newspaper, href: "/" },
    { id: "online", label: "Live News", icon: Zap, href: "/?mode=online" },
    { id: "pulse", label: "India Pulse", icon: Activity, href: "/?mode=pulse" },
    { id: "smart-news", label: "Smart News", icon: Sparkles, href: smartNewsHref },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 bg-white/90 backdrop-blur-md pb-[env(safe-area-inset-bottom)] dark:border-slate-800 dark:bg-slate-900/90 md:hidden"
    >
      <div className="grid grid-cols-4">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const baseClasses = `relative flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] transition-colors ${
            isActive
              ? "font-semibold text-[#14202e] dark:text-[#5b93d6]"
              : "font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`;

          const inner = (
            <>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 h-0.5 w-10 -translate-x-1/2 rounded-full bg-[#14202e] dark:bg-[#5b93d6]"
                />
              )}
              <Icon className="h-4.5 w-4.5" strokeWidth={isActive ? 2.3 : 1.9} />
              <span className="leading-none">{item.label}</span>
            </>
          );

          const tabId = item.id;
          if (tabId !== "smart-news" && onModeSelect) {
            return (
              <button
                key={tabId}
                type="button"
                onClick={() => onModeSelect(tabId)}
                aria-current={isActive ? "page" : undefined}
                className={baseClasses}
              >
                {inner}
              </button>
            );
          }

          return (
            <Link
              key={item.id}
              href={item.href ?? "/"}
              aria-current={isActive ? "page" : undefined}
              className={baseClasses}
            >
              {inner}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
