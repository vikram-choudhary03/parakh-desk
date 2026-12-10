// GET /api/health — probes every data source and model provider and reports whether
// each one is reachable from this server, with latency. Used to check Vercel vs NSE.

import { callNseTool, NSE_MCP_EOD, NSE_MCP_LIVE } from "@/lib/data/nseMcp";
import { corpInfoUrl } from "@/lib/data/nseFilings";
import { searchNews } from "@/lib/data/news";
import { kvPing, storeKind } from "@/lib/store/redis";
import { clientIp, rateLimit } from "@/lib/ratelimit";


type Probe = { status: "ok" | "failed" | "skipped"; ms: number; detail?: string };

async function probe(fn: () => Promise<string | void>): Promise<Probe> {
  const t0 = Date.now();
  try {
    const detail = await fn();
    return { status: "ok", ms: Date.now() - t0, ...(detail ? { detail } : {}) };
  } catch (e) {
    return { status: "failed", ms: Date.now() - t0, detail: (e as Error).message.slice(0, 160) };
  }
}

async function timedFetch(url: string, init: RequestInit = {}, ms = 6000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req: Request) {
  // Each check calls the model providers, so limit it to protect the free quotas.
  const rl = await rateLimit(`health:${clientIp(req)}`, 6, 60);
  if (!rl.ok) {
    return Response.json({ error: "Too many health checks. Try again shortly." }, { status: 429, headers: { "Retry-After": String(rl.retryInSec) } });
  }
  const gemini = process.env.GEMINI_API_KEY;
  const groq = process.env.GROQ_API_KEY;

  const [nseLive, nseEod, nseFilings, yahoo, news, geminiP, groqP, store] = await Promise.all([
    probe(async () => {
      const q = await callNseTool<{ stock: { lastTradedPrice: number } }>(NSE_MCP_LIVE, "cm_get_stock_quote", { symbol: "SBIN" });
      return `SBIN ${q.stock.lastTradedPrice}`;
    }),
    probe(async () => {
      const v = await callNseTool<{ beta: number }>(NSE_MCP_EOD, "get_volatility", { symbol: "SBIN", days: 20 });
      return v ? "ok" : undefined;
    }),
    probe(async () => {
      const r = await timedFetch(corpInfoUrl("SBIN"), {
        headers: {
          "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36",
          Accept: "application/json",
          Referer: "https://www.nseindia.in/",
        },
      }, 4000);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      await r.json();
    }),
    probe(async () => {
      const r = await timedFetch("https://query1.finance.yahoo.com/v8/finance/chart/%5ENSEI?range=5d&interval=1d", {
        headers: { "User-Agent": "Mozilla/5.0" },
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
    }),
    probe(async () => {
      // Same code path the verifier uses, so a failure here shows the real error.
      const hits = await searchNews("RBI repo rate when:14d", 5);
      return `${hits.length} results`;
    }),
    gemini
      ? probe(async () => {
          const r = await timedFetch(
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
            {
              method: "POST",
              headers: { "Content-Type": "application/json", "x-goog-api-key": gemini },
              body: JSON.stringify({ contents: [{ parts: [{ text: "Reply OK" }] }] }),
            },
            15000,
          );
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
        })
      : Promise.resolve<Probe>({ status: "skipped", ms: 0, detail: "GEMINI_API_KEY not set" }),
    groq
      ? probe(async () => {
          const r = await timedFetch("https://api.groq.com/openai/v1/models", {
            headers: { Authorization: `Bearer ${groq}` },
          });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
        })
      : Promise.resolve<Probe>({ status: "skipped", ms: 0, detail: "GROQ_API_KEY not set" }),
    probe(async () => {
      if (!(await kvPing())) throw new Error("ping failed");
      return storeKind;
    }),
  ]);

  const checks = {
    "NSE MCP (live quotes)": nseLive,
    "NSE MCP (end-of-day)": nseEod,
    "NSE filings": nseFilings,
    "Yahoo Finance": yahoo,
    "Google News": news,
    Gemini: geminiP,
    Groq: groqP,
    Store: store,
  };
  const ok = Object.values(checks).every((c) => c.status !== "failed");
  return Response.json(
    { ok, at: new Date().toISOString(), region: process.env.VERCEL_REGION ?? "local", checks },
    { headers: { "Cache-Control": "no-store" } },
  );
}
