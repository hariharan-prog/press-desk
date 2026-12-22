"use client";

import { useEffect } from "react";

interface UseNewsShortcutsOptions {
  enabled: boolean;
  itemCount: number;
  focusedIndex: number;
  onFocusIndexChange: (nextIndex: number) => void;
  onClipFocused: () => void;
  onEmailFocused: () => void;
  onWhatsAppFocused: () => void;
  onEscape: () => void;
  onToggleHelp: () => void;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (target.isContentEditable) return true;
  return false;
}

export function useNewsShortcuts({
  enabled,
  itemCount,
  focusedIndex,
  onFocusIndexChange,
  onClipFocused,
  onEmailFocused,
  onWhatsAppFocused,
  onEscape,
  onToggleHelp,
}: UseNewsShortcutsOptions): void {
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === "Escape") {
        onEscape();
        return;
      }

      if (isTypingTarget(event.target)) return;

      const key = event.key;
      if (key === "j" || key === "J") {
        if (itemCount <= 0) return;
        event.preventDefault();
        const next = focusedIndex < 0 ? 0 : Math.min(itemCount - 1, focusedIndex + 1);
        onFocusIndexChange(next);
        return;
      }
      if (key === "k" || key === "K") {
        if (itemCount <= 0) return;
        event.preventDefault();
        const next = focusedIndex <= 0 ? 0 : focusedIndex - 1;
        onFocusIndexChange(next);
        return;
      }
      if (key === "s" || key === "S") {
        if (focusedIndex < 0 || focusedIndex >= itemCount) return;
        event.preventDefault();
        onClipFocused();
        return;
      }
      if (key === "e" || key === "E") {
        if (focusedIndex < 0 || focusedIndex >= itemCount) return;
        event.preventDefault();
        onEmailFocused();
        return;
      }
      if (key === "w" || key === "W") {
        if (focusedIndex < 0 || focusedIndex >= itemCount) return;
        event.preventDefault();
        onWhatsAppFocused();
        return;
      }
      if (key === "?") {
        event.preventDefault();
        onToggleHelp();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    enabled,
    itemCount,
    focusedIndex,
    onFocusIndexChange,
    onClipFocused,
    onEmailFocused,
    onWhatsAppFocused,
    onEscape,
    onToggleHelp,
  ]);
}
