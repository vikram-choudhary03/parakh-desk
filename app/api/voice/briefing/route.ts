// Bolna tool endpoint (get_desk_briefing) and the source of the briefing sent at call start.
import type { NextRequest } from "next/server";
import type { RunResult, Ticker } from "@/lib/types";
import { TICKER_RE } from "@/lib/types";
import { kvGet } from "@/lib/store/redis";
import { checkCompliance, DISCLAIMER_EN, DISCLAIMER_HI } from "@/lib/compliance";
import { registerStocks, stockInfo, stockName } from "@/lib/data/universe";
import { clientIp, rateLimit } from "@/lib/ratelimit";


const pct = (x: number) => `${Math.round(x * 100)}%`;

/** A compliance-checked briefing under 2 KB, built only from the latest run. */
export function buildBriefing(run: RunResult | null, lang: "en" | "hi", ticker?: Ticker): string {
  if (!run) return lang === "hi" ? "डेस्क ने अभी कोई रिसर्च नहीं की है।" : "The desk has not run any research yet.";
  registerStocks(run.stocks);
  const fs = ticker ? run.forecasts.filter((f) => f.ticker === ticker) : run.forecasts;
  const lines = fs.map((f) => {
    const ex = run.explain.perTicker[f.ticker]?.[lang];
    const reason = f.reasons[0]?.text ?? "";
    const risk = f.risks[0]?.text ?? "";
    const n = Math.round(f.probability * 100);
    const head =
      lang === "hi"
        ? `${stockName(f.ticker, "hi")}: अगले 4 हफ्तों में NIFTY 50 से बेहतर करने की संभावना 100 में से लगभग ${n} है।`
        : `${stockInfo(f.ticker).name} (${f.ticker}): about ${n} in 100 chance to beat NIFTY 50 in 4 weeks (${pct(f.probability)}).`;
    return `${head} ${ex || `${f.thesis} Reason: ${reason} Risk: ${risk}`}`;
  });
  const held = run.feed
    .filter((x) => x.status !== "admitted")
    .map((x) =>
      lang === "hi"
        ? x.status === "quarantined"
          ? `टिप "${x.headline.slice(0, 80)}" अलग रख दी गई, क्योंकि इसमें छिपे हुए निर्देश मिले।`
          : `टिप "${x.headline.slice(0, 80)}" रोक दी गई, क्योंकि किसी भरोसेमंद स्रोत ने इसकी पुष्टि नहीं की।`
        : `Tip "${x.headline.slice(0, 80)}" was ${x.status === "quarantined" ? "set aside" : "held back"}: ${x.statusReason ?? ""}`,
    );
  let text = [...lines, ...held.slice(0, 2), lang === "hi" ? DISCLAIMER_HI : DISCLAIMER_EN].join("\n");
  text = checkCompliance(text).cleaned;
  return text.length > 1900 ? `${text.slice(0, 1890)}…` : text;
}

export async function GET(req: NextRequest) {
  const rl = await rateLimit(`briefing:${clientIp(req)}`, 120, 60);
  if (!rl.ok) return Response.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": String(rl.retryInSec) } });
  const sp = req.nextUrl.searchParams;
  const sessionId = sp.get("session_id") ?? sp.get("sessionId") ?? "";
  const lang = sp.get("lang") === "hi" ? "hi" : "en";
  const t = (sp.get("ticker") ?? "").toUpperCase();
  const ticker = TICKER_RE.test(t) ? (t as Ticker) : undefined;
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(sessionId)) return Response.json({ briefing: buildBriefing(null, lang) });
  const run = await kvGet<RunResult>(`run:${sessionId}`);
  return Response.json({ briefing: buildBriefing(run, lang, ticker) }, { headers: { "Cache-Control": "no-store" } });
}
