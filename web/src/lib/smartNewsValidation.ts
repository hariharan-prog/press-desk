import { ALL_LANGUAGES } from "@/data/mockNews";
import {
  COUNTRY_CODES,
  SMART_NEWS_CATEGORIES,
  type DeliveryChannel,
  type EmailDeliveryMode,
  type NewsCategory,
  type SmartNewsFieldErrors,
  type SmartNewsInput,
} from "@/types/smartNews";
import type { Language } from "@/types/epaper";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const VALID_CATEGORIES = new Set<string>(SMART_NEWS_CATEGORIES.map((c) => c.value));
const VALID_CHANNELS = new Set<string>(["whatsapp", "email"]);
const VALID_EMAIL_MODES = new Set<string>(["digest", "separate", "both"]);
const VALID_LANGUAGES = new Set<string>(ALL_LANGUAGES);
const VALID_COUNTRY_CODES = new Set<string>(COUNTRY_CODES.map((c) => c.code));

export function sanitizeWhatsappDigits(raw: string): string {
  return raw.replace(/\D/g, "");
}

export function validateSmartNewsInput(raw: Partial<SmartNewsInput>): {
  valid: boolean;
  errors: SmartNewsFieldErrors;
  normalized: {
    email: string;
    countryCode: string;
    whatsappNumber: string;
    fullWhatsappNumber: string;
    categories: NewsCategory[];
    deliveryChannels: DeliveryChannel[];
    emailDeliveryMode: EmailDeliveryMode;
    preferredLanguages: Language[];
    deliveryTime: string;
  };
} {
  const errors: SmartNewsFieldErrors = {};

  const email = typeof raw.email === "string" ? raw.email.trim().toLowerCase() : "";
  if (!email) {
    errors.email = "Email address is required.";
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = "Please enter a valid email address (e.g., name@example.com).";
  }

  const candidateCode = typeof raw.countryCode === "string" ? raw.countryCode.trim() : "+91";
  const countryCode = VALID_COUNTRY_CODES.has(candidateCode) ? candidateCode : "+91";

  const whatsappDigits = sanitizeWhatsappDigits(
    typeof raw.whatsappNumber === "string" ? raw.whatsappNumber : ""
  );
  if (!whatsappDigits) {
    errors.whatsappNumber = "WhatsApp number is required.";
  } else if (countryCode === "+91" && whatsappDigits.length !== 10) {
    errors.whatsappNumber = "Please enter a valid 10-digit Indian WhatsApp number.";
  } else if (whatsappDigits.length < 7 || whatsappDigits.length > 15) {
    errors.whatsappNumber = "Please enter a valid WhatsApp number (7 to 15 digits).";
  }

  const rawCategories = Array.isArray(raw.categories) ? raw.categories : [];
  const categories = Array.from(
    new Set(rawCategories.filter((c): c is NewsCategory => typeof c === "string" && VALID_CATEGORIES.has(c)))
  );
  if (categories.length === 0) {
    errors.categories = "Please select at least 1 news category.";
  }

  const rawChannels = Array.isArray(raw.deliveryChannels) ? raw.deliveryChannels : [];
  const deliveryChannels = Array.from(
    new Set(rawChannels.filter((ch): ch is DeliveryChannel => typeof ch === "string" && VALID_CHANNELS.has(ch)))
  );
  if (deliveryChannels.length === 0) {
    errors.deliveryChannels = "Please choose at least 1 delivery channel (WhatsApp or Email).";
  }

  const rawEmailMode = typeof raw.emailDeliveryMode === "string" ? raw.emailDeliveryMode.trim() : "both";
  const emailDeliveryMode: EmailDeliveryMode = VALID_EMAIL_MODES.has(rawEmailMode)
    ? (rawEmailMode as EmailDeliveryMode)
    : "both";

  const rawLanguages = Array.isArray(raw.preferredLanguages) ? raw.preferredLanguages : [];
  const preferredLanguages = Array.from(
    new Set(rawLanguages.filter((lang): lang is Language => typeof lang === "string" && VALID_LANGUAGES.has(lang)))
  );

  const deliveryTime =
    typeof raw.deliveryTime === "string" && TIME_REGEX.test(raw.deliveryTime.trim())
      ? raw.deliveryTime.trim()
      : "08:00";
  if (typeof raw.deliveryTime === "string" && raw.deliveryTime.trim() && !TIME_REGEX.test(raw.deliveryTime.trim())) {
    errors.deliveryTime = "Please choose a valid delivery time.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalized: {
      email,
      countryCode,
      whatsappNumber: whatsappDigits,
      fullWhatsappNumber: `${countryCode}${whatsappDigits}`,
      categories,
      deliveryChannels,
      emailDeliveryMode,
      preferredLanguages,
      deliveryTime,
    },
  };
}
