import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  SMART_NEWS_COOKIE_NAME,
  getPreferencesByUserId,
  savePreferencesForUser,
  updateSmartNewsPreferences,
} from "@/lib/smartNewsStore";
import { validateSmartNewsInput } from "@/lib/smartNewsValidation";
import type { SmartNewsInput } from "@/types/smartNews";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

function clearLegacyCookie(response: NextResponse): NextResponse {
  response.cookies.set(SMART_NEWS_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}

export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to access Smart News.", userId: null, preferences: null },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const preferences = await getPreferencesByUserId(user.id);
    const response = NextResponse.json(
      { userId: user.id, userEmail: user.email, preferences },
      { status: 200, headers: NO_STORE_HEADERS }
    );
    return clearLegacyCookie(response);
  } catch {
    return NextResponse.json(
      { error: "Unable to load Smart News preferences." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to save Smart News preferences." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const body = (await request.json()) as Partial<SmartNewsInput>;
    const validation = validateSmartNewsInput(body);

    if (!validation.valid) {
      return NextResponse.json(
        {
          error: "Please fix the highlighted fields before saving.",
          fieldErrors: validation.errors,
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const existing = await getPreferencesByUserId(user.id);
    const saved = await savePreferencesForUser(user.id, validation.normalized);

    const response = NextResponse.json(
      { userId: saved.userId, preferences: saved },
      { status: existing ? 200 : 201, headers: NO_STORE_HEADERS }
    );
    return clearLegacyCookie(response);
  } catch {
    return NextResponse.json(
      { error: "Could not save Smart News preferences. Please try again." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to update Smart News preferences." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const body = (await request.json()) as Partial<SmartNewsInput>;
    const validation = validateSmartNewsInput(body);

    if (!validation.valid) {
      return NextResponse.json(
        {
          error: "Please fix the highlighted fields before saving changes.",
          fieldErrors: validation.errors,
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const updated = await updateSmartNewsPreferences(user.id, validation.normalized);
    if (!updated) {
      return NextResponse.json(
        { error: "Smart News profile not found for this account." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const response = NextResponse.json(
      { userId: updated.userId, preferences: updated },
      { status: 200, headers: NO_STORE_HEADERS }
    );
    return clearLegacyCookie(response);
  } catch {
    return NextResponse.json(
      { error: "Could not update Smart News preferences. Please try again." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
