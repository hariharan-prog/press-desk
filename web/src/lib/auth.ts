import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "pressdesk_session";
export const SUPABASE_TOKEN_COOKIE = "pressdesk_sb_token";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export function getSupabaseConfig(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return null;
  return { url: url.replace(/\/$/, ""), key };
}

export function getSessionCookieOptions(maxAge: number = SESSION_TTL_SECONDS) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

interface SupabaseAuthUser {
  id: string;
  email?: string;
  created_at?: string;
  user_metadata?: { name?: string; full_name?: string };
}

function mapSupabaseUser(user: SupabaseAuthUser): PublicUser {
  const email = user.email ?? "";
  return {
    id: user.id,
    name:
      user.user_metadata?.name ||
      user.user_metadata?.full_name ||
      email.split("@")[0] ||
      "Reader",
    email,
    createdAt: user.created_at ?? new Date().toISOString(),
  };
}

export async function supabaseSignUp(
  name: string,
  email: string,
  password: string
): Promise<
  | { ok: true; user: PublicUser; accessToken: string | null; expiresIn?: number }
  | { ok: false; status: number; error: string }
> {
  const cfg = getSupabaseConfig();
  if (!cfg) return { ok: false, status: 500, error: "Supabase is not configured." };

  const res = await fetch(`${cfg.url}/auth/v1/signup`, {
    method: "POST",
    headers: {
      apikey: cfg.key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      password,
      data: { name },
    }),
  });

  const data = (await res.json()) as {
    access_token?: string | null;
    expires_in?: number;
    user?: SupabaseAuthUser;
    id?: string;
    email?: string;
    created_at?: string;
    user_metadata?: { name?: string };
    msg?: string;
    error_description?: string;
    message?: string;
  };

  if (!res.ok) {
    const msg =
      data.msg ||
      data.error_description ||
      data.message ||
      "Could not create account.";
    return { ok: false, status: res.status === 422 ? 409 : res.status, error: msg };
  }

  const userObj = data.user ?? (data.id ? data : undefined);
  if (!userObj?.id) {
    return { ok: false, status: 500, error: "Unexpected response from Supabase Auth." };
  }

  return {
    ok: true,
    user: mapSupabaseUser(userObj as SupabaseAuthUser),
    accessToken: data.access_token ?? null,
    expiresIn: data.expires_in,
  };
}

export async function supabaseSignIn(
  email: string,
  password: string
): Promise<
  | { ok: true; user: PublicUser; accessToken: string; expiresIn?: number }
  | { ok: false; status: number; error: string }
> {
  const cfg = getSupabaseConfig();
  if (!cfg) return { ok: false, status: 500, error: "Supabase is not configured." };

  const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: cfg.key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });

  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    user?: SupabaseAuthUser;
    msg?: string;
    error_description?: string;
    message?: string;
  };

  if (!res.ok || !data.access_token || !data.user) {
    const msg =
      data.msg ||
      data.error_description ||
      data.message ||
      "Invalid email or password.";
    return { ok: false, status: 401, error: msg };
  }

  return {
    ok: true,
    user: mapSupabaseUser(data.user),
    accessToken: data.access_token,
    expiresIn: data.expires_in,
  };
}

export async function supabaseGetUser(accessToken: string): Promise<PublicUser | null> {
  const cfg = getSupabaseConfig();
  if (!cfg || !accessToken) return null;

  try {
    const res = await fetch(`${cfg.url}/auth/v1/user`, {
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as SupabaseAuthUser;
    return data?.id ? mapSupabaseUser(data) : null;
  } catch {
    return null;
  }
}

export async function supabaseSignOut(accessToken: string): Promise<void> {
  const cfg = getSupabaseConfig();
  if (!cfg || !accessToken) return;
  try {
    await fetch(`${cfg.url}/auth/v1/logout`, {
      method: "POST",
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch {
    // Ignore logout network error
  }
}

/* ===========================
   Local File Fallback (when Supabase env vars are unset)
   =========================== */
const DATA_DIR = process.env.VERCEL
  ? path.join("/tmp", "pressdesk-data")
  : path.join(process.cwd(), "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const SECRET_FILE = path.join(DATA_DIR, ".session_secret");

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getSessionSecret(): string {
  if (process.env.PRESSDESK_SESSION_SECRET) {
    return process.env.PRESSDESK_SESSION_SECRET;
  }
  ensureDataDir();
  if (fs.existsSync(SECRET_FILE)) {
    const existing = fs.readFileSync(SECRET_FILE, "utf8").trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(SECRET_FILE, generated, { encoding: "utf8", mode: 0o600 });
  return generated;
}

export function readUsers(): StoredUser[] {
  ensureDataDir();
  if (!fs.existsSync(USERS_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(USERS_FILE, "utf8")) as unknown;
    return Array.isArray(parsed) ? (parsed as StoredUser[]) : [];
  } catch {
    return [];
  }
}

function writeUsers(users: StoredUser[]): void {
  ensureDataDir();
  const tmpFile = `${USERS_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(users, null, 2), "utf8");
  fs.renameSync(tmpFile, USERS_FILE);
}

export function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

export function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt ?? crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, actualSalt, 64).toString("hex");
  return { salt: actualSalt, hash };
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(storedHash, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function findUserByEmail(email: string): StoredUser | undefined {
  const normalized = email.trim().toLowerCase();
  return readUsers().find((u) => u.email.toLowerCase() === normalized);
}

export function createUser(name: string, email: string, password: string): PublicUser {
  const normalizedEmail = email.trim().toLowerCase();
  const users = readUsers();
  if (users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    throw new Error("EMAIL_EXISTS");
  }
  const { salt, hash } = hashPassword(password);
  const newUser: StoredUser = {
    id: crypto.randomUUID(),
    name: name.trim(),
    email: normalizedEmail,
    salt,
    passwordHash: hash,
    createdAt: new Date().toISOString(),
  };
  users.push(newUser);
  writeUsers(users);
  return toPublicUser(newUser);
}

interface SessionPayload {
  userId: string;
  exp: number;
}

export function signSessionToken(userId: string): string {
  const payload: SessionPayload = {
    userId,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!payload?.userId || typeof payload.exp !== "number") return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function getAuthenticatedUser(): Promise<PublicUser | null> {
  const store = await cookies();

  if (getSupabaseConfig()) {
    const sbToken = store.get(SUPABASE_TOKEN_COOKIE)?.value;
    if (!sbToken) return null;
    return supabaseGetUser(sbToken);
  }

  const token = store.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;
  const user = readUsers().find((u) => u.id === payload.userId);
  return user ? toPublicUser(user) : null;
}
