import type { NextRequest } from "next/server";
import { z } from "zod";
import { TICKER_RE, type AnalyzeRequest, type FeedItem } from "@/lib/types";
import { isListed } from "@/lib/data/listed";
import { runDesk } from "@/lib/pipeline/run";
import { encodeEvent } from "@/lib/agents/envelope";
import { rateLimit } from "@/lib/ratelimit";

export const maxDuration = 300;

// Only these fields are accepted from the browser. Any status, tier or verification the
// client sends is dropped: the server decides those every time.
const FeedIn = z.object({
  id: z.string().min(1).max(64),
  addedAt: z.string().max(40).optional(),
  headline: z.string().trim().min(1).max(300),
  body: z.string().max(20_000).default(""),
  url: z.string().url().max(1000).optional().or(z.literal("").transform(() => undefined)),
  claimedSource: z.enum(["regulator", "exchange", "major_news", "social", "anonymous", "pasted_doc"]).default("anonymous"),
});

const Body = z.object({
  sessionId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
  tickers: z.array(z.string().trim().toUpperCase().regex(TICKER_RE, "not an NSE symbol")).min(1).max(5),
  feed: z.array(FeedIn).max(20).default([]),
  refreshData: z.boolean().optional(),
});

function ipOf(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request", issues: parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`) }, { status: 400 });
  }
  const rl = await rateLimit(`analyze:${ipOf(req)}`, 20, 3600);
  if (!rl.ok) {
    return Response.json({ error: `Too many runs from this network. Try again in ${rl.retryInSec} seconds.`, retryInSec: rl.retryInSec }, { status: 429, headers: { "Retry-After": String(rl.retryInSec) } });
  }
  const { sessionId, tickers, feed, refreshData } = parsed.data;
  const unknown = (await Promise.all(tickers.map(async (t) => ((await isListed(t)) ? null : t)))).filter(Boolean);
  if (unknown.length) {
    return Response.json({ error: `${unknown.join(", ")} is not listed on NSE. Search by company name to pick a listed stock.` }, { status: 400 });
  }
  const request: AnalyzeRequest = {
    sessionId,
    tickers,
    refreshData,
    feed: feed.map<FeedItem>((f) => ({
      id: f.id,
      sessionId,
      addedAt: f.addedAt ?? new Date().toISOString(),
      headline: f.headline,
      body: f.body,
      url: f.url,
      claimedSource: f.claimedSource,
    })),
  };

  const encoder = new TextEncoder();
  const iterator = runDesk(request);
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await iterator.next();
        if (done) controller.close();
        else controller.enqueue(encoder.encode(encodeEvent(value)));
      } catch (e) {
        controller.enqueue(encoder.encode(encodeEvent({ type: "error", message: (e as Error).message })));
        controller.close();
      }
    },
    async cancel() {
      await iterator.return(undefined);
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
