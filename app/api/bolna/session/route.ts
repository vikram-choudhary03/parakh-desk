// Mints a short-lived Bolna web-call session. The bn- key never reaches the browser.
// The briefing is built on the server from the latest run and passed as a prompt variable.
import type { NextRequest } from "next/server";
import type { RunResult } from "@/lib/types";
import { kvGet } from "@/lib/store/redis";
import { rateLimit } from "@/lib/ratelimit";
import { buildBriefing } from "@/app/api/voice/briefing/route";


export async function POST(req: NextRequest) {
  const key = process.env.BOLNA_API_KEY;
  const agentId = process.env.BOLNA_AGENT_ID;
  if (!key || !agentId) return Response.json({ error: "Voice is not set up on this server." }, { status: 503 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rl = await rateLimit(`bolna:${ip}`, 6, 3600);
  if (!rl.ok) return Response.json({ error: `Voice call limit reached. Try again in ${rl.retryInSec} seconds.` }, { status: 429 });

  const body = (await req.json().catch(() => ({}))) as {
    user_data?: { session_id?: string; lang?: string; language?: string };
  };
  const q = req.nextUrl.searchParams;
  const sessionId = String(body.user_data?.session_id ?? q.get("sessionId") ?? "");
  const langRaw = body.user_data?.lang ?? body.user_data?.language ?? q.get("lang");
  const lang = langRaw === "hi" || langRaw?.toLowerCase() === "hindi" ? "hi" : "en";
  const run = /^[A-Za-z0-9_-]{8,64}$/.test(sessionId) ? await kvGet<RunResult>(`run:${sessionId}`) : null;

  const r = await fetch("https://api.bolna.ai/web-call/freeswitch-session", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ agent_id: agentId, user_data: { session_id: sessionId || "none", briefing: buildBriefing(run, lang) } }),
    signal: AbortSignal.timeout(15_000),
  });
  const json = await r.json().catch(() => ({ error: "Bad response from Bolna" }));
  return Response.json(json, { status: r.status, headers: { "Cache-Control": "no-store" } });
}
