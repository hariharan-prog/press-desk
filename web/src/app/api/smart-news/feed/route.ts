import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  filterSmartNewsArticles,
  getTodayIST,
  loadSmartNewsFeed,
} from "@/lib/smartNewsFeed";
import {
  getPreferencesByUserId,
  getUserPreferences,
} from "@/lib/smartNewsStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

export async function GET(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to access your Smart News feed." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");
    const language = searchParams.get("language");
    const state = searchParams.get("state");
    const date = searchParams.get("date");
    const query = searchParams.get("q");
    const applyPrefs = searchParams.get("personalized") !== "false";

    const [preferences, userPreferences] = applyPrefs
      ? await Promise.all([
          getPreferencesByUserId(user.id),
          getUserPreferences(user.id),
        ])
      : [null, null];

    const todayIst = getTodayIST();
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

    const latestEditionDate = articles[0]?.editionDate ?? feed.articles[0]?.editionDate ?? null;
    const isStale = Boolean(latestEditionDate && latestEditionDate < todayIst);

    return NextResponse.json(
      {
        source: feed.source,
        generatedAt: feed.generatedAt,
        todayIst,
        latestEditionDate,
        isStale,
        pipeline: feed.pipeline,
        totalPapers: feed.totalPapers,
        totalAvailableArticles: feed.totalArticles,
        totalMatchedArticles: articles.length,
        articles,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to load Smart News feed." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
