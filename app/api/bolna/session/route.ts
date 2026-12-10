// POST /api/bolna/session — mints a short-lived Bolna web-call session. The bn- key never reaches
// the browser. The briefing is built on the server from the latest run and passed as a prompt variable.
import type { NextRequest } from "next/server";
import type { RunResult } from "@/lib/types";
import { kvGet } from "@/lib/store/redis";
import { clientIp, rateLimit, SESSION_ID_RE, tooManyRequests } from "@/lib/ratelimit";
import { buildBriefing } from "@/lib/voice/briefing";

const BOLNA_SESSION_URL = "https://api.bolna.ai/web-call/freeswitch-session";
const BOLNA_TIMEOUT_MS = 15_000;

export async function POST(req: NextRequest) {
  const key = process.env.BOLNA_API_KEY;
  const agentId = process.env.BOLNA_AGENT_ID;
  if (!key || !agentId) return Response.json({ error: "Voice is not set up on this server." }, { status: 503 });

  const rl = await rateLimit(`bolna:${clientIp(req)}`, 6, 3600);
  if (!rl.ok) return tooManyRequests(rl, "Voice call limit reached.");

  const body = (await req.json().catch(() => ({}))) as {
    user_data?: { session_id?: string; lang?: string; language?: string };
  };
  const q = req.nextUrl.searchParams;
  const sessionId = String(body.user_data?.session_id ?? q.get("sessionId") ?? "");
  const langRaw = body.user_data?.lang ?? body.user_data?.language ?? q.get("lang");
  const lang = langRaw === "hi" || langRaw?.toLowerCase() === "hindi" ? "hi" : "en";
  const run = SESSION_ID_RE.test(sessionId) ? await kvGet<RunResult>(`run:${sessionId}`) : null;

  try {
    const r = await fetch(BOLNA_SESSION_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ agent_id: agentId, user_data: { session_id: sessionId || "none", briefing: buildBriefing(run, lang) } }),
      signal: AbortSignal.timeout(BOLNA_TIMEOUT_MS),
    });
    if (!r.ok) {
      console.warn(`[bolna] session request failed: HTTP ${r.status}`);
      return Response.json({ error: "The voice service could not start a call. Try again in a minute." }, { status: 502 });
    }
    const session: unknown = await r.json();
    return Response.json(session, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.warn(`[bolna] session request failed: ${(e as Error).message}`);
    return Response.json({ error: "The voice service did not respond. Try again in a minute." }, { status: 502 });
  }
}
