import type { NextRequest } from "next/server";
import type { RunResult } from "@/lib/types";
import { kvGet } from "@/lib/store/redis";
import { readLedger } from "@/lib/ledger";
import { clientIp, rateLimit } from "@/lib/ratelimit";

// GET /api/session?sessionId=… — the last run and forecast ledger for one browser session.
export async function GET(req: NextRequest) {
  const rl = await rateLimit(`session:${clientIp(req)}`, 120, 60);
  if (!rl.ok) return Response.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": String(rl.retryInSec) } });
  const sessionId = req.nextUrl.searchParams.get("sessionId") ?? "";
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(sessionId)) return Response.json({ error: "Invalid sessionId" }, { status: 400 });
  const [run, ledger] = await Promise.all([kvGet<RunResult>(`run:${sessionId}`), readLedger(sessionId)]);
  return Response.json({ run: run ?? null, ledger }, { headers: { "Cache-Control": "no-store" } });
}
