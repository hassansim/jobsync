import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import {
  reapStaleRuns,
  runDueAutomations,
  runPrunes,
} from "@/lib/scheduler";
import { SCHEDULER_CONSTANTS } from "@/lib/constants";
import { log } from "@/lib/telemetry";

// Serverless replacement for the node-cron scheduler. Vercel Cron (vercel.json)
// or any external pinger calls this with "Authorization: Bearer $CRON_SECRET".
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function isAuthorized(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function GET(request: Request) {
  if (!isAuthorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!SCHEDULER_CONSTANTS.ENABLED) {
    return NextResponse.json({ ok: true, skipped: "scheduler disabled" });
  }

  const startedAt = Date.now();
  const reaped = await reapStaleRuns();
  // Both log and swallow their own errors
  await runDueAutomations();
  await runPrunes();

  const durationMs = Date.now() - startedAt;
  log.info("[Cron] Run finished", {
    "cron.reaped": reaped,
    "cron.duration_ms": durationMs,
  });
  return NextResponse.json({ ok: true, reaped, durationMs });
}
