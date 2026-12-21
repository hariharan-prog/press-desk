import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  SMART_NEWS_COOKIE_NAME,
  generateSmartNewsUserId,
  getSmartNewsCookieOptions,
  getSmartNewsPreferences,
  saveSmartNewsPreferences,
  updateSmartNewsPreferences,
} from "@/lib/smartNewsStore";
import { validateSmartNewsInput } from "@/lib/smartNewsValidation";
import type { SmartNewsInput } from "@/types/smartNews";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sanitizeUserId(value: string | null | undefined): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return "";
  // Restrict to safe identifier chars
  return /^[a-zA-Z0-9_-]{6,80}$/.test(trimmed) ? trimmed : "";
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const queryUserId = sanitizeUserId(searchParams.get("userId"));
    const cookieStore = await cookies();
    const cookieUserId = sanitizeUserId(cookieStore.get(SMART_NEWS_COOKIE_NAME)?.value);

    const userId = queryUserId || cookieUserId;
    if (!userId) {
      return NextResponse.json({ userId: null, preferences: null }, { status: 200 });
    }

    const preferences = await getSmartNewsPreferences(userId);
    return NextResponse.json(
      { userId, preferences },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to load Smart News preferences." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<SmartNewsInput>;
    const validation = validateSmartNewsInput(body);

    if (!validation.valid) {
      return NextResponse.json(
        {
          error: "Please fix the highlighted fields before saving.",
          fieldErrors: validation.errors,
        },
        { status: 400 }
      );
    }

    const cookieStore = await cookies();
    const cookieUserId = sanitizeUserId(cookieStore.get(SMART_NEWS_COOKIE_NAME)?.value);
    const bodyUserId = sanitizeUserId(body.userId);
    const userId = cookieUserId || bodyUserId || generateSmartNewsUserId();

    const existing = await getSmartNewsPreferences(userId);
    const saved = await saveSmartNewsPreferences({
      userId,
      ...validation.normalized,
    });

    const response = NextResponse.json(
      { userId: saved.userId, preferences: saved },
      { status: existing ? 200 : 201 }
    );
    response.cookies.set(
      SMART_NEWS_COOKIE_NAME,
      saved.userId,
      getSmartNewsCookieOptions()
    );
    return response;
  } catch {
    return NextResponse.json(
      { error: "Could not save Smart News preferences. Please try again." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as Partial<SmartNewsInput>;
    const validation = validateSmartNewsInput(body);

    if (!validation.valid) {
      return NextResponse.json(
        {
          error: "Please fix the highlighted fields before saving changes.",
          fieldErrors: validation.errors,
        },
        { status: 400 }
      );
    }

    const cookieStore = await cookies();
    const cookieUserId = sanitizeUserId(cookieStore.get(SMART_NEWS_COOKIE_NAME)?.value);
    const bodyUserId = sanitizeUserId(body.userId);
    const userId = cookieUserId || bodyUserId;

    if (!userId) {
      return NextResponse.json(
        { error: "No saved Smart News profile found. Please save preferences first." },
        { status: 400 }
      );
    }

    const updated = await updateSmartNewsPreferences(userId, validation.normalized);
    if (!updated) {
      return NextResponse.json(
        { error: "Smart News profile not found for this user." },
        { status: 404 }
      );
    }

    const response = NextResponse.json(
      { userId: updated.userId, preferences: updated },
      { status: 200 }
    );
    response.cookies.set(
      SMART_NEWS_COOKIE_NAME,
      updated.userId,
      getSmartNewsCookieOptions()
    );
    return response;
  } catch {
    return NextResponse.json(
      { error: "Could not update Smart News preferences. Please try again." },
      { status: 500 }
    );
  }
}
