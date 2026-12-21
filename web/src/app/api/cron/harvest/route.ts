import crypto from "crypto";
import { NextResponse } from "next/server";
import { runHarvest } from "@/lib/harvester";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function extractToken(request: Request): string {
  const auth = request.headers.get("authorization") ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return (request.headers.get("x-harvest-token") ?? "").trim();
}

function isAuthorized(request: Request): boolean {
  const expected = process.env.HARVEST_SYNC_TOKEN?.trim() ?? "";
  const provided = extractToken(request);
  if (!expected || !provided) return false;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(provided, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runHarvest();
    console.log(
      `[cron/harvest] today=${result.todayIst} scraped=${result.scraped} todayCount=${result.todayCount} failed=${result.failedCount} ms=${result.elapsedMs} skipped=${Boolean(result.skippedSync)} sync=${JSON.stringify(result.sync)}`
    );
    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Harvest failed";
    console.error("[cron/harvest] failed:", message);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
