import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { SmartNewsPreferences } from "@/types/smartNews";

export const SMART_NEWS_COOKIE_NAME = "smart_news_uid";
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365; // 1 year

const DATA_DIR = process.env.VERCEL
  ? path.join("/tmp", "pressdesk-data")
  : path.join(process.cwd(), "data");
const STORE_FILE = path.join(DATA_DIR, "smart-news-users.json");

type SmartNewsDb = Record<string, SmartNewsPreferences>;

export interface UserPreferencesRecord {
  user_id: string;
  preferred_categories: string[];
  preferred_languages: string[];
  preferred_states: string[];
  keywords: string[];
  updated_at?: string;
}

function getSupabaseRpcConfig(): { url: string; key: string; token: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const token = process.env.HARVEST_SYNC_TOKEN?.trim();
  if (!url || !key || !token) return null;
  return { url, key, token };
}

async function callSupabaseRpc<T>(
  fnName: string,
  payload: Record<string, unknown>
): Promise<T> {
  const cfg = getSupabaseRpcConfig();
  if (!cfg) {
    throw new Error("Supabase RPC is not configured.");
  }

  const res = await fetch(`${cfg.url}/rest/v1/rpc/${fnName}`, {
    method: "POST",
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      p_token: cfg.token,
      ...payload,
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Supabase RPC ${fnName} failed (${res.status}): ${text.slice(0, 200)}`);
  }

  const text = await res.text();
  if (!text || text === "null") return null as T;
  return JSON.parse(text) as T;
}

async function mirrorToUserPreferences(pref: SmartNewsPreferences): Promise<void> {
  if (!getSupabaseRpcConfig()) return;
  try {
    await callSupabaseRpc("upsert_user_preferences", {
      p_user_id: pref.userId,
      p_categories: pref.categories,
      p_languages: pref.preferredLanguages,
      p_states: [],
      p_keywords: [],
    });
  } catch {
    // Non-fatal mirror keep-alive during schema transition
  }
}

export async function getUserPreferences(
  userId: string
): Promise<UserPreferencesRecord | null> {
  if (!userId || !getSupabaseRpcConfig()) return null;
  try {
    return await callSupabaseRpc<UserPreferencesRecord | null>("get_user_preferences", {
      p_user_id: userId,
    });
  } catch {
    return null;
  }
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readDb(): SmartNewsDb {
  ensureDataDir();
  if (!fs.existsSync(STORE_FILE)) {
    return {};
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, "utf8").trim();
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return parsed as SmartNewsDb;
  } catch {
    return {};
  }
}

function writeDb(db: SmartNewsDb): void {
  ensureDataDir();
  const tempFile = `${STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tempFile, STORE_FILE);
}

export function generateSmartNewsUserId(): string {
  return `sn_${crypto.randomUUID()}`;
}

export function getSmartNewsCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  };
}

export async function getPreferencesByUserId(
  userId: string
): Promise<SmartNewsPreferences | null> {
  if (!userId || !userId.trim()) return null;
  const cleanId = userId.trim();
  if (getSupabaseRpcConfig()) {
    return callSupabaseRpc<SmartNewsPreferences | null>("get_smart_news_pref", {
      p_user_id: cleanId,
    });
  }
  const db = readDb();
  return Object.prototype.hasOwnProperty.call(db, cleanId)
    ? db[cleanId] ?? null
    : null;
}

export const getSmartNewsPreferences = getPreferencesByUserId;

export async function savePreferencesForUser(
  userId: string,
  prefs: Omit<SmartNewsPreferences, "userId" | "createdAt" | "updatedAt">
): Promise<SmartNewsPreferences> {
  const cleanId = userId.trim();
  if (!cleanId) {
    throw new Error("Authenticated userId is required.");
  }
  const record = { userId: cleanId, ...prefs };
  if (getSupabaseRpcConfig()) {
    const saved = await callSupabaseRpc<SmartNewsPreferences>("upsert_smart_news_pref", {
      p_record: record,
    });
    await mirrorToUserPreferences(saved);
    return saved;
  }
  const db = readDb();
  const existing = Object.prototype.hasOwnProperty.call(db, cleanId)
    ? db[cleanId]
    : undefined;
  const now = new Date().toISOString();

  const saved: SmartNewsPreferences = {
    ...record,
    userId: cleanId,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  db[cleanId] = saved;
  writeDb(db);
  return saved;
}

export async function saveSmartNewsPreferences(
  record: Omit<SmartNewsPreferences, "createdAt" | "updatedAt">
): Promise<SmartNewsPreferences> {
  const { userId, ...rest } = record;
  return savePreferencesForUser(userId, rest);
}

export async function updateSmartNewsPreferences(
  userId: string,
  updates: Omit<SmartNewsPreferences, "userId" | "createdAt" | "updatedAt">
): Promise<SmartNewsPreferences | null> {
  if (getSupabaseRpcConfig()) {
    const updated = await callSupabaseRpc<SmartNewsPreferences | null>(
      "update_smart_news_pref",
      {
        p_user_id: userId,
        p_record: updates,
      }
    );
    if (updated) {
      await mirrorToUserPreferences(updated);
    }
    return updated;
  }
  const db = readDb();
  const existing = db[userId];
  if (!existing) return null;

  const updated: SmartNewsPreferences = {
    userId,
    ...updates,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  };

  db[userId] = updated;
  writeDb(db);
  return updated;
}

export async function listSmartNewsUsers(): Promise<SmartNewsPreferences[]> {
  return Object.values(readDb());
}

export async function listSmartNewsEmailSubscribers(): Promise<SmartNewsPreferences[]> {
  if (getSupabaseRpcConfig()) {
    const rows = await callSupabaseRpc<SmartNewsPreferences[]>(
      "list_smart_news_email_subscribers",
      {}
    );
    return Array.isArray(rows) ? rows : [];
  }
  return Object.values(readDb()).filter((u) =>
    u.deliveryChannels.includes("email")
  );
}
