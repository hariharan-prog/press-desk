import type { Language } from "@/types/epaper";

export type DeliveryChannel = "whatsapp" | "email";

export type EmailDeliveryMode = "digest" | "separate" | "both";

export type NewsCategory =
  | "Politics"
  | "Business"
  | "Sports"
  | "Cinema"
  | "Technology"
  | "Editorial"
  | "National"
  | "World"
  | "Education"
  | "Health"
  | "Local News";

export interface SmartNewsPreferences {
  userId: string;
  email: string;
  countryCode: string;
  whatsappNumber: string; // Digits only (national number)
  fullWhatsappNumber: string; // e.g. "+919876543210"
  categories: NewsCategory[];
  deliveryChannels: DeliveryChannel[];
  emailDeliveryMode: EmailDeliveryMode;
  preferredLanguages: Language[];
  deliveryTime: string; // "HH:mm" IST (24-hour)
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
}

export interface SmartNewsInput {
  userId?: string;
  email: string;
  countryCode: string;
  whatsappNumber: string;
  categories: NewsCategory[];
  deliveryChannels: DeliveryChannel[];
  emailDeliveryMode?: EmailDeliveryMode;
  preferredLanguages: Language[];
  deliveryTime: string;
}

export type SmartNewsFieldErrors = Partial<
  Record<
    "email" | "whatsappNumber" | "categories" | "deliveryChannels" | "deliveryTime",
    string
  >
>;

export const SMART_NEWS_CATEGORIES: ReadonlyArray<{
  value: NewsCategory;
  label: string;
  description: string;
}> = [
  { value: "Politics", label: "Politics", description: "Policy, parliament & civic updates" },
  { value: "Business", label: "Business", description: "Markets, economy & startups" },
  { value: "Sports", label: "Sports", description: "Cricket, scores & tournaments" },
  { value: "Cinema", label: "Cinema", description: "Movies, reviews & entertainment" },
  { value: "Technology", label: "Technology", description: "AI, gadgets & digital trends" },
  { value: "Editorial", label: "Editorial", description: "Opinions, columns & analysis" },
  { value: "National", label: "National", description: "Top headlines across India" },
  { value: "World", label: "World", description: "Global affairs & diplomacy" },
  { value: "Education", label: "Education", description: "Exams, campuses & careers" },
  { value: "Health", label: "Health", description: "Wellness, medicine & public health" },
  { value: "Local News", label: "Local News", description: "City & regional stories near you" },
];

export const COUNTRY_CODES: ReadonlyArray<{
  code: string;
  label: string;
  flag: string;
}> = [
  { code: "+91", label: "India", flag: "IN" },
  { code: "+1", label: "USA / Canada", flag: "US" },
  { code: "+44", label: "United Kingdom", flag: "UK" },
  { code: "+971", label: "UAE", flag: "AE" },
  { code: "+65", label: "Singapore", flag: "SG" },
  { code: "+60", label: "Malaysia", flag: "MY" },
  { code: "+61", label: "Australia", flag: "AU" },
  { code: "+49", label: "Germany", flag: "DE" },
];

export const EMAIL_DELIVERY_MODES: ReadonlyArray<{
  value: EmailDeliveryMode;
  label: string;
  description: string;
}> = [
  {
    value: "both",
    label: "Both (Recommended)",
    description: "Send 1 full daily digest + separate email for each category",
  },
  {
    value: "digest",
    label: "Entire Digest Only",
    description: "Send 1 combined email with all your selected news",
  },
  {
    value: "separate",
    label: "Separate by Category",
    description: "Send 1 dedicated email for each category separately",
  },
];

export const DELIVERY_TIME_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
}> = [
  { value: "07:30", label: "07:30 AM IST" },
  { value: "08:00", label: "08:00 AM IST" },
  { value: "09:00", label: "09:00 AM IST" },
  { value: "10:30", label: "10:30 AM IST" },
  { value: "12:00", label: "12:00 PM IST" },
  { value: "14:00", label: "02:00 PM IST" },
  { value: "18:00", label: "06:00 PM IST" },
  { value: "20:00", label: "08:00 PM IST" },
];

export function formatDeliveryTime(time24: string): string {
  const match = DELIVERY_TIME_OPTIONS.find((opt) => opt.value === time24);
  if (match) return match.label;
  const parts = time24.split(":");
  if (parts.length !== 2) return time24;
  const hour = Number.parseInt(parts[0], 10);
  const minute = parts[1];
  if (Number.isNaN(hour)) return time24;
  const suffix = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${String(hour12).padStart(2, "0")}:${minute} ${suffix} IST`;
}
