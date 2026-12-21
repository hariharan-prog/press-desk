"use client";

import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Globe2,
  Mail,
  MessageCircle,
  Pencil,
  Tag,
} from "lucide-react";
import {
  EMAIL_DELIVERY_MODES,
  formatDeliveryTime,
  type SmartNewsPreferences,
} from "@/types/smartNews";

interface SmartNewsSummaryProps {
  preferences: SmartNewsPreferences;
  onEdit: () => void;
}

function formatUpdatedTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return (
    date.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    }) + " IST"
  );
}

export function SmartNewsSummary({ preferences, onEdit }: SmartNewsSummaryProps) {
  const hasWhatsapp = preferences.deliveryChannels.includes("whatsapp");
  const hasEmail = preferences.deliveryChannels.includes("email");

  return (
    <section className="rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-5 shadow-sm sm:p-7 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[var(--ink-border)] pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Preferences Active &amp; Saved
          </div>
          <h2 className="font-editorial text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
            Your Smart News Summary
          </h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Last updated: {formatUpdatedTimestamp(preferences.updatedAt)}
          </p>
        </div>

        <button
          type="button"
          onClick={onEdit}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-4 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-subtle)]"
        >
          <Pencil className="h-3.5 w-3.5" />
          Edit Preferences
        </button>
      </div>

      {/* Contact & Delivery Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-[var(--ink-border)] bg-[var(--paper-bg)] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
            Email Address
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)] break-all">
            <Mail className="h-4 w-4 shrink-0 text-[var(--accent-press)]" />
            <span>{preferences.email}</span>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--ink-border)] bg-[var(--paper-bg)] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
            WhatsApp Number
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
            <MessageCircle className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              {preferences.countryCode} {preferences.whatsappNumber}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--ink-border)] bg-[var(--paper-bg)] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
            Active Delivery Channels
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {hasWhatsapp && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </span>
            )}
            {hasEmail && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-300">
                <Mail className="h-3.5 w-3.5" />
                Email ({EMAIL_DELIVERY_MODES.find((m) => m.value === preferences.emailDeliveryMode)?.label ?? "Both"})
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--ink-border)] bg-[var(--paper-bg)] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
            Daily Delivery Time
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
            <Clock className="h-4 w-4 shrink-0 text-[var(--accent-vermilion)]" />
            <span>{formatDeliveryTime(preferences.deliveryTime)}</span>
          </div>
        </div>
      </div>

      {/* Categories */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
          <Tag className="h-3.5 w-3.5" />
          Selected News Categories ({preferences.categories.length})
        </div>
        <div className="flex flex-wrap gap-2">
          {preferences.categories.map((category) => (
            <span
              key={category}
              className="rounded-full border border-[var(--ink-border)] bg-[var(--paper-subtle)] px-3 py-1 text-xs font-semibold text-[var(--ink-primary)]"
            >
              {category}
            </span>
          ))}
        </div>
      </div>

      {/* Preferred Languages */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
          <Globe2 className="h-3.5 w-3.5" />
          Preferred Languages
        </div>
        {preferences.preferredLanguages.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {preferences.preferredLanguages.map((language) => (
              <span
                key={language}
                className="rounded-full border border-[var(--accent-press)]/30 bg-[var(--accent-press)]/8 px-3 py-1 text-xs font-semibold text-[var(--accent-press)]"
              >
                {language}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[var(--ink-secondary)]">
            All newsstand languages included.
          </p>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex flex-col gap-3 border-t border-[var(--ink-border)] pt-5 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-5 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-subtle)]"
        >
          <Pencil className="h-4 w-4" />
          Edit Preferences
        </button>

        <Link
          href="/smart-news/home"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#14202e] px-6 text-sm font-semibold text-[#f6f3ed] transition-colors hover:bg-[#1e3a5f] dark:bg-[#5b93d6] dark:text-[#0f141b] dark:hover:bg-[#77a8e0]"
        >
          Go to Smart News Home
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}
