// GET /api/voice/briefing — Bolna tool endpoint (get_desk_briefing): the latest run, spoken-ready.
import type { NextRequest } from "next/server";
import type { RunResult, Ticker } from "@/lib/types";
import { TICKER_RE } from "@/lib/types";
import { kvGet } from "@/lib/store/redis";
import { buildBriefing } from "@/lib/voice/briefing";
import { clientIp, rateLimit, SESSION_ID_RE, tooManyRequests } from "@/lib/ratelimit";

export async function GET(req: NextRequest) {
  const rl = await rateLimit(`briefing:${clientIp(req)}`, 120, 60);
  if (!rl.ok) return tooManyRequests(rl);
  const sp = req.nextUrl.searchParams;
  const sessionId = sp.get("session_id") ?? sp.get("sessionId") ?? "";
  const lang = sp.get("lang") === "hi" ? "hi" : "en";
  const t = (sp.get("ticker") ?? "").toUpperCase();
  const ticker: Ticker | undefined = TICKER_RE.test(t) ? t : undefined;
  const run = SESSION_ID_RE.test(sessionId) ? await kvGet<RunResult>(`run:${sessionId}`) : null;
  return Response.json({ briefing: buildBriefing(run, lang, ticker) }, { headers: { "Cache-Control": "no-store" } });
}
