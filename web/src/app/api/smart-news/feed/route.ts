import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { filterSmartNewsArticles, loadSmartNewsFeed } from "@/lib/smartNewsFeed";
import {
  SMART_NEWS_COOKIE_NAME,
  getSmartNewsPreferences,
  getUserPreferences,
} from "@/lib/smartNewsStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");
    const language = searchParams.get("language");
    const state = searchParams.get("state");
    const date = searchParams.get("date");
    const query = searchParams.get("q");
    const applyPrefs = searchParams.get("personalized") !== "false";

    const cookieStore = await cookies();
    const uid = cookieStore.get(SMART_NEWS_COOKIE_NAME)?.value?.trim() ?? "";

    const [preferences, userPreferences] =
      applyPrefs && uid
        ? await Promise.all([
            getSmartNewsPreferences(uid),
            getUserPreferences(uid),
          ])
        : [null, null];

    const feed = await loadSmartNewsFeed({
      date,
      category,
      language,
      state,
      query,
      preferences,
      userPreferences,
    });

    const articles = filterSmartNewsArticles(feed.articles, {
      preferences,
      userPreferences,
      category,
      language,
      state,
      query,
    });

    return NextResponse.json(
      {
        source: feed.source,
        generatedAt: feed.generatedAt,
        pipeline: feed.pipeline,
        totalPapers: feed.totalPapers,
        totalAvailableArticles: feed.totalArticles,
        totalMatchedArticles: articles.length,
        articles,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to load Smart News feed." },
      { status: 500 }
    );
  }
}
