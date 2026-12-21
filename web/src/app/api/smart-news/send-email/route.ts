import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { sendSmartNewsEmails } from "@/lib/emailDigest";
import { filterSmartNewsArticles, loadSmartNewsFeed } from "@/lib/smartNewsFeed";
import {
  SMART_NEWS_COOKIE_NAME,
  getSmartNewsPreferences,
} from "@/lib/smartNewsStore";
import type { EmailDeliveryMode } from "@/types/smartNews";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const VALID_MODES = new Set<string>(["digest", "separate", "both"]);

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      userId?: string;
      mode?: string;
    };
    const cookieStore = await cookies();
    const cookieUid = cookieStore.get(SMART_NEWS_COOKIE_NAME)?.value?.trim() ?? "";
    const bodyUid = typeof body.userId === "string" ? body.userId.trim() : "";
    const userId = cookieUid || bodyUid;

    if (!userId) {
      return NextResponse.json(
        { error: "Save your Smart News preferences before sending an email digest." },
        { status: 400 }
      );
    }

    const preferences = await getSmartNewsPreferences(userId);
    if (!preferences) {
      return NextResponse.json(
        { error: "Smart News preferences not found for this user." },
        { status: 404 }
      );
    }

    if (!preferences.deliveryChannels.includes("email")) {
      return NextResponse.json(
        { error: "Email delivery is disabled in your Smart News preferences." },
        { status: 400 }
      );
    }

    const modeOverride: EmailDeliveryMode | undefined =
      typeof body.mode === "string" && VALID_MODES.has(body.mode)
        ? (body.mode as EmailDeliveryMode)
        : undefined;

    const feed = await loadSmartNewsFeed();
    const matchedArticles = filterSmartNewsArticles(feed.articles, { preferences });

    const result = await sendSmartNewsEmails(preferences, matchedArticles, modeOverride);
    if (!result.ok) {
      return NextResponse.json(
        {
          ok: false,
          configured: result.configured,
          error: result.error,
        },
        { status: result.configured ? 500 : 503 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        sentTo: preferences.email,
        mode: result.mode,
        emailsSent: result.emailsSent,
        sentCategories: result.sentCategories,
        sentCount: result.totalStoriesIncluded,
        source: feed.source,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Could not send Smart News email digest." },
      { status: 500 }
    );
  }
}
