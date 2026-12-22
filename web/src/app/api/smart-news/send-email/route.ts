import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { sendSingleArticleEmail, sendSmartNewsEmails } from "@/lib/emailDigest";
import { filterSmartNewsArticles, loadSmartNewsFeed } from "@/lib/smartNewsFeed";
import { getPreferencesByUserId } from "@/lib/smartNewsStore";
import type { EmailDeliveryMode } from "@/types/smartNews";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const VALID_MODES = new Set<string>(["digest", "separate", "both"]);

export async function POST(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to send Smart News emails." },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      mode?: string;
      articleId?: string;
    };

    const preferences = await getPreferencesByUserId(user.id);
    if (!preferences) {
      return NextResponse.json(
        { error: "Save your Smart News preferences before sending an email digest." },
        { status: 404 }
      );
    }

    if (!preferences.deliveryChannels.includes("email")) {
      return NextResponse.json(
        { error: "Email delivery is disabled in your Smart News preferences." },
        { status: 400 }
      );
    }

    const feed = await loadSmartNewsFeed();

    // Send a single selected article when articleId is supplied
    if (typeof body.articleId === "string" && body.articleId.trim()) {
      const targetId = body.articleId.trim();
      const article = feed.articles.find((a) => a.id === targetId);
      if (!article) {
        return NextResponse.json(
          { ok: false, error: "Selected article could not be found." },
          { status: 404 }
        );
      }

      const singleResult = await sendSingleArticleEmail(preferences, article);
      if (!singleResult.ok) {
        return NextResponse.json(
          {
            ok: false,
            configured: singleResult.configured,
            error: singleResult.error,
          },
          { status: singleResult.configured ? 500 : 503 }
        );
      }

      return NextResponse.json(
        {
          ok: true,
          sentTo: preferences.email,
          mode: "single",
          emailsSent: 1,
          sentCount: 1,
          articleId: article.id,
          source: feed.source,
        },
        { status: 200 }
      );
    }

    const modeOverride: EmailDeliveryMode | undefined =
      typeof body.mode === "string" && VALID_MODES.has(body.mode)
        ? (body.mode as EmailDeliveryMode)
        : undefined;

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
