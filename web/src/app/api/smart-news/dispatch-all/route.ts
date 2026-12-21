import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { sendSmartNewsEmails } from "@/lib/emailDigest";
import { filterSmartNewsArticles, loadSmartNewsFeed } from "@/lib/smartNewsFeed";
import { listSmartNewsEmailSubscribers } from "@/lib/smartNewsStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isAuthorized(request: Request): boolean {
  const expected = process.env.HARVEST_SYNC_TOKEN?.trim() ?? "";
  const auth = request.headers.get("authorization") ?? "";
  const provided = auth.toLowerCase().startsWith("bearer ")
    ? auth.slice(7).trim()
    : "";
  if (!expected || !provided) return false;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(provided, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Triggered automatically after the daily 51-paper OCR + English translation pipeline
 * finishes storing articles in Supabase. Sends personalized emails (Entire Digest,
 * Separate by Category, or Both) to every subscribed reader.
 */
export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const subscribers = await listSmartNewsEmailSubscribers();
    if (subscribers.length === 0) {
      return NextResponse.json({ ok: true, subscribers: 0, sent: 0, failed: 0 });
    }

    const feed = await loadSmartNewsFeed();
    let sent = 0;
    let failed = 0;
    const details: Array<{ email: string; ok: boolean; emailsSent?: number; error?: string }> = [];

    for (const pref of subscribers) {
      const matched = filterSmartNewsArticles(feed.articles, { preferences: pref });
      const res = await sendSmartNewsEmails(pref, matched);
      if (res.ok) {
        sent += res.emailsSent;
        details.push({ email: pref.email, ok: true, emailsSent: res.emailsSent });
      } else {
        failed += 1;
        details.push({ email: pref.email, ok: false, error: res.error });
      }
    }

    return NextResponse.json({
      ok: true,
      feedSource: feed.source,
      totalArticles: feed.totalArticles,
      subscribers: subscribers.length,
      emailsSent: sent,
      failed,
      details,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Dispatch failed" },
      { status: 500 }
    );
  }
}
