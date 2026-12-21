"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  BookOpenText,
  Briefcase,
  Check,
  Clock,
  Cpu,
  Film,
  Globe,
  GraduationCap,
  HeartPulse,
  Landmark,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Newspaper,
  Save,
  Trophy,
  X,
} from "lucide-react";
import { ALL_LANGUAGES } from "@/data/mockNews";
import {
  sanitizeWhatsappDigits,
  validateSmartNewsInput,
} from "@/lib/smartNewsValidation";
import {
  COUNTRY_CODES,
  DELIVERY_TIME_OPTIONS,
  EMAIL_DELIVERY_MODES,
  SMART_NEWS_CATEGORIES,
  type DeliveryChannel,
  type EmailDeliveryMode,
  type NewsCategory,
  type SmartNewsFieldErrors,
  type SmartNewsPreferences,
} from "@/types/smartNews";
import type { Language } from "@/types/epaper";

interface SmartNewsFormProps {
  mode: "create" | "edit";
  initialValues?: SmartNewsPreferences | null;
  onSuccess: (preferences: SmartNewsPreferences) => void;
  onCancel?: () => void;
}

const CATEGORY_ICONS: Record<NewsCategory, typeof Landmark> = {
  Politics: Landmark,
  Business: Briefcase,
  Sports: Trophy,
  Cinema: Film,
  Technology: Cpu,
  Editorial: BookOpenText,
  National: Newspaper,
  World: Globe,
  Education: GraduationCap,
  Health: HeartPulse,
  "Local News": MapPin,
};

export function SmartNewsForm({
  mode,
  initialValues,
  onSuccess,
  onCancel,
}: SmartNewsFormProps) {
  const [email, setEmail] = useState<string>(initialValues?.email ?? "");
  const [countryCode, setCountryCode] = useState<string>(
    initialValues?.countryCode ?? "+91"
  );
  const [whatsappNumber, setWhatsappNumber] = useState<string>(
    initialValues?.whatsappNumber ?? ""
  );
  const [categories, setCategories] = useState<NewsCategory[]>(
    initialValues?.categories ?? []
  );
  const [deliveryChannels, setDeliveryChannels] = useState<DeliveryChannel[]>(
    initialValues?.deliveryChannels ?? []
  );
  const [emailDeliveryMode, setEmailDeliveryMode] = useState<EmailDeliveryMode>(
    initialValues?.emailDeliveryMode ?? "both"
  );
  const [preferredLanguages, setPreferredLanguages] = useState<Language[]>(
    initialValues?.preferredLanguages ?? []
  );
  const [deliveryTime, setDeliveryTime] = useState<string>(
    initialValues?.deliveryTime ?? "08:00"
  );

  const [fieldErrors, setFieldErrors] = useState<SmartNewsFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const allSelected = categories.length === SMART_NEWS_CATEGORIES.length;

  const clearFieldError = (field: keyof SmartNewsFieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const toggleCategory = (cat: NewsCategory) => {
    clearFieldError("categories");
    setCategories((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat]
    );
  };

  const handleToggleAllCategories = () => {
    clearFieldError("categories");
    if (allSelected) {
      setCategories([]);
    } else {
      setCategories(SMART_NEWS_CATEGORIES.map((c) => c.value));
    }
  };

  const toggleChannel = (channel: DeliveryChannel) => {
    clearFieldError("deliveryChannels");
    setDeliveryChannels((prev) =>
      prev.includes(channel)
        ? prev.filter((item) => item !== channel)
        : [...prev, channel]
    );
  };

  const toggleLanguage = (lang: Language) => {
    setPreferredLanguages((prev) =>
      prev.includes(lang) ? prev.filter((item) => item !== lang) : [...prev, lang]
    );
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitError(null);

    const payload = {
      userId: initialValues?.userId,
      email,
      countryCode,
      whatsappNumber,
      categories,
      deliveryChannels,
      emailDeliveryMode,
      preferredLanguages,
      deliveryTime,
    };

    const validation = validateSmartNewsInput(payload);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      setSubmitError("Please fix the highlighted fields before saving.");
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/smart-news", {
        method: mode === "edit" ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: initialValues?.userId,
          ...validation.normalized,
        }),
      });

      const data = (await response.json()) as {
        preferences?: SmartNewsPreferences;
        error?: string;
        fieldErrors?: SmartNewsFieldErrors;
      };

      if (!response.ok || !data.preferences) {
        if (data.fieldErrors) {
          setFieldErrors(data.fieldErrors);
        }
        setSubmitError(
          data.error ?? "Unable to save preferences. Please try again."
        );
        return;
      }

      onSuccess(data.preferences);
    } catch {
      setSubmitError("Network error while saving preferences. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      noValidate
      className="rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-5 shadow-sm sm:p-7 space-y-8"
    >
      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Section 1: Contact Details */}
      <div className="space-y-4">
        <div>
          <h2 className="font-editorial text-lg font-bold text-[var(--ink-primary)]">
            1. Delivery Contact Details
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
            Where should we send your daily Smart News briefing?
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Email Address */}
          <div>
            <label
              htmlFor="sn-email"
              className="mb-1.5 block text-xs font-semibold text-[var(--ink-primary)]"
            >
              Email Address <span className="text-[var(--accent-vermilion)]">*</span>
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-secondary)]" />
              <input
                id="sn-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError("email");
                }}
                placeholder="you@example.com"
                autoComplete="email"
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? "sn-email-error" : undefined}
                className={`h-11 w-full rounded-lg border bg-[var(--paper-bg)] pl-9 pr-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/70 focus:outline-none focus:ring-2 ${
                  fieldErrors.email
                    ? "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20"
                    : "border-[var(--ink-border)] focus:border-[var(--accent-press)] focus:ring-[var(--accent-press)]/20"
                }`}
              />
            </div>
            {fieldErrors.email && (
              <p
                id="sn-email-error"
                className="mt-1.5 flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {fieldErrors.email}
              </p>
            )}
          </div>

          {/* WhatsApp Number */}
          <div>
            <label
              htmlFor="sn-whatsapp"
              className="mb-1.5 block text-xs font-semibold text-[var(--ink-primary)]"
            >
              WhatsApp Number <span className="text-[var(--accent-vermilion)]">*</span>
            </label>
            <div className="flex gap-2">
              <select
                value={countryCode}
                onChange={(e) => {
                  setCountryCode(e.target.value);
                  clearFieldError("whatsappNumber");
                }}
                aria-label="Country code"
                className="h-11 w-[104px] shrink-0 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-2 text-xs font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-press)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-press)]/20"
              >
                {COUNTRY_CODES.map((entry) => (
                  <option key={entry.code} value={entry.code}>
                    {entry.flag} {entry.code}
                  </option>
                ))}
              </select>
              <div className="relative flex-1 min-w-0">
                <MessageCircle className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-secondary)]" />
                <input
                  id="sn-whatsapp"
                  type="tel"
                  inputMode="numeric"
                  value={whatsappNumber}
                  onChange={(e) => {
                    setWhatsappNumber(sanitizeWhatsappDigits(e.target.value));
                    clearFieldError("whatsappNumber");
                  }}
                  placeholder={countryCode === "+91" ? "9876543210" : "Phone digits"}
                  autoComplete="tel-national"
                  aria-invalid={Boolean(fieldErrors.whatsappNumber)}
                  aria-describedby={
                    fieldErrors.whatsappNumber ? "sn-whatsapp-error" : undefined
                  }
                  className={`h-11 w-full rounded-lg border bg-[var(--paper-bg)] pl-9 pr-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/70 focus:outline-none focus:ring-2 ${
                    fieldErrors.whatsappNumber
                      ? "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20"
                      : "border-[var(--ink-border)] focus:border-[var(--accent-press)] focus:ring-[var(--accent-press)]/20"
                  }`}
                />
              </div>
            </div>
            {fieldErrors.whatsappNumber && (
              <p
                id="sn-whatsapp-error"
                className="mt-1.5 flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {fieldErrors.whatsappNumber}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Section 2: News Categories */}
      <div className="space-y-3 border-t border-[var(--ink-border)] pt-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-editorial text-lg font-bold text-[var(--ink-primary)]">
              2. News Categories <span className="text-[var(--accent-vermilion)]">*</span>
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Choose the topics you want curated daily ({categories.length} of{" "}
              {SMART_NEWS_CATEGORIES.length} selected).
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleAllCategories}
            className="inline-flex h-8 items-center rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-3 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-subtle)]"
          >
            {allSelected ? "Clear All" : "Select All"}
          </button>
        </div>

        <div
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3"
          role="group"
          aria-label="News categories"
        >
          {SMART_NEWS_CATEGORIES.map((item) => {
            const Icon = CATEGORY_ICONS[item.value];
            const checked = categories.includes(item.value);
            return (
              <button
                key={item.value}
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => toggleCategory(item.value)}
                className={`group flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
                  checked
                    ? "border-[#14202e] bg-[#14202e]/5 shadow-xs dark:border-[#5b93d6] dark:bg-[#5b93d6]/12"
                    : "border-[var(--ink-border)] bg-[var(--paper-bg)] hover:border-[var(--accent-press)]/50 hover:bg-[var(--paper-subtle)]/70"
                }`}
              >
                <span
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    checked
                      ? "bg-[#14202e] text-[#f6f3ed] dark:bg-[#5b93d6] dark:text-[#0f141b]"
                      : "bg-[var(--paper-surface)] text-[var(--ink-secondary)] border border-[var(--ink-border)] group-hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>

                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                      {item.label}
                    </span>
                    <span
                      className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors ${
                        checked
                          ? "border-[#14202e] bg-[#14202e] text-white dark:border-[#5b93d6] dark:bg-[#5b93d6] dark:text-[#0f141b]"
                          : "border-[var(--ink-border)] bg-[var(--paper-surface)]"
                      }`}
                    >
                      {checked && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-[var(--ink-secondary)]">
                    {item.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {fieldErrors.categories && (
          <p className="flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            {fieldErrors.categories}
          </p>
        )}
      </div>

      {/* Section 3: Delivery Channels & Time */}
      <div className="space-y-4 border-t border-[var(--ink-border)] pt-6">
        <div>
          <h2 className="font-editorial text-lg font-bold text-[var(--ink-primary)]">
            3. Delivery Channels <span className="text-[var(--accent-vermilion)]">*</span>
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
            Select WhatsApp only, Email only, or both channels for daily alerts.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* WhatsApp Channel Card */}
          <button
            type="button"
            role="checkbox"
            aria-checked={deliveryChannels.includes("whatsapp")}
            onClick={() => toggleChannel("whatsapp")}
            className={`flex items-center gap-3.5 rounded-xl border p-4 text-left transition-all ${
              deliveryChannels.includes("whatsapp")
                ? "border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950/35"
                : "border-[var(--ink-border)] bg-[var(--paper-bg)] hover:border-emerald-500/50"
            }`}
          >
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                deliveryChannels.includes("whatsapp")
                  ? "bg-emerald-600 text-white"
                  : "bg-[var(--paper-surface)] text-emerald-600 border border-[var(--ink-border)]"
              }`}
            >
              <MessageCircle className="h-5 w-5" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold text-[var(--ink-primary)]">
                Send via WhatsApp
              </span>
              <span className="block text-xs text-[var(--ink-secondary)]">
                Instant concise morning briefing
              </span>
            </span>
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                deliveryChannels.includes("whatsapp")
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-[var(--ink-border)] bg-[var(--paper-surface)]"
              }`}
            >
              {deliveryChannels.includes("whatsapp") && (
                <Check className="h-3.5 w-3.5 stroke-[3]" />
              )}
            </span>
          </button>

          {/* Email Channel Card */}
          <button
            type="button"
            role="checkbox"
            aria-checked={deliveryChannels.includes("email")}
            onClick={() => toggleChannel("email")}
            className={`flex items-center gap-3.5 rounded-xl border p-4 text-left transition-all ${
              deliveryChannels.includes("email")
                ? "border-[#1e3a5f] bg-[#1e3a5f]/8 dark:border-[#5b93d6] dark:bg-[#5b93d6]/15"
                : "border-[var(--ink-border)] bg-[var(--paper-bg)] hover:border-[var(--accent-press)]/50"
            }`}
          >
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                deliveryChannels.includes("email")
                  ? "bg-[#1e3a5f] text-white dark:bg-[#5b93d6] dark:text-[#0f141b]"
                  : "bg-[var(--paper-surface)] text-[var(--accent-press)] border border-[var(--ink-border)]"
              }`}
            >
              <Mail className="h-5 w-5" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold text-[var(--ink-primary)]">
                Send via Email
              </span>
              <span className="block text-xs text-[var(--ink-secondary)]">
                Formatted daily digest in your inbox
              </span>
            </span>
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                deliveryChannels.includes("email")
                  ? "border-[#1e3a5f] bg-[#1e3a5f] text-white dark:border-[#5b93d6] dark:bg-[#5b93d6] dark:text-[#0f141b]"
                  : "border-[var(--ink-border)] bg-[var(--paper-surface)]"
              }`}
            >
              {deliveryChannels.includes("email") && (
                <Check className="h-3.5 w-3.5 stroke-[3]" />
              )}
            </span>
          </button>
        </div>

        {fieldErrors.deliveryChannels && (
          <p className="flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            {fieldErrors.deliveryChannels}
          </p>
        )}

        {/* Email Delivery Format */}
        {deliveryChannels.includes("email") && (
          <div className="space-y-2 pt-2">
            <div className="text-xs font-semibold text-[var(--ink-primary)]">
              Email Format
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {EMAIL_DELIVERY_MODES.map((opt) => {
                const selected = emailDeliveryMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setEmailDeliveryMode(opt.value)}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      selected
                        ? "border-[#1e3a5f] bg-[#1e3a5f]/8 dark:border-[#5b93d6] dark:bg-[#5b93d6]/15"
                        : "border-[var(--ink-border)] bg-[var(--paper-bg)] hover:border-[var(--accent-press)]/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--ink-primary)]">
                        {opt.label}
                      </span>
                      <span
                        className={`h-3.5 w-3.5 rounded-full border-2 ${
                          selected
                            ? "border-[#1e3a5f] bg-[#1e3a5f] dark:border-[#5b93d6] dark:bg-[#5b93d6]"
                            : "border-[var(--ink-border)]"
                        }`}
                      />
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[var(--ink-secondary)]">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Delivery Time Selector */}
        <div className="max-w-xs pt-2">
          <label
            htmlFor="sn-delivery-time"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]"
          >
            <Clock className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
            Preferred Daily Delivery Time
          </label>
          <select
            id="sn-delivery-time"
            value={deliveryTime}
            onChange={(e) => {
              setDeliveryTime(e.target.value);
              clearFieldError("deliveryTime");
            }}
            className="h-10 w-full rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-3 text-sm font-medium text-[var(--ink-primary)] focus:border-[var(--accent-press)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-press)]/20"
          >
            {DELIVERY_TIME_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {fieldErrors.deliveryTime && (
            <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {fieldErrors.deliveryTime}
            </p>
          )}
        </div>
      </div>

      {/* Section 4: Preferred Languages (Optional) */}
      <div className="space-y-3 border-t border-[var(--ink-border)] pt-6">
        <div>
          <h2 className="font-editorial text-lg font-bold text-[var(--ink-primary)]">
            4. Preferred Languages{" "}
            <span className="font-sans text-xs font-normal text-[var(--ink-secondary)]">
              (Optional)
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
            Leave empty to include headlines across all newsstand languages, or pick
            your favorites.
          </p>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Preferred languages">
          {ALL_LANGUAGES.map((lang) => {
            const active = preferredLanguages.includes(lang);
            return (
              <button
                key={lang}
                type="button"
                role="checkbox"
                aria-checked={active}
                onClick={() => toggleLanguage(lang)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? "border-[#14202e] bg-[#14202e] text-[#f6f3ed] dark:border-[#5b93d6] dark:bg-[#5b93d6] dark:text-[#0f141b]"
                    : "border-[var(--ink-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:border-[var(--ink-primary)]/40 hover:text-[var(--ink-primary)]"
                }`}
              >
                {active && <Check className="h-3 w-3 stroke-[3]" />}
                {lang}
              </button>
            );
          })}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--ink-border)] pt-5">
        {mode === "edit" && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] px-5 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-subtle)] disabled:opacity-60"
          >
            <X className="h-4 w-4" />
            Cancel
          </button>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex h-11 min-w-[190px] items-center justify-center gap-2 rounded-lg bg-[#14202e] px-6 text-sm font-semibold text-[#f6f3ed] transition-colors hover:bg-[#1e3a5f] disabled:opacity-70 dark:bg-[#5b93d6] dark:text-[#0f141b] dark:hover:bg-[#77a8e0]"
        >
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          {isSubmitting
            ? "Saving…"
            : mode === "edit"
            ? "Save Changes"
            : "Save Preferences"}
        </button>
      </div>
    </form>
  );
}
