// What-if for held-back economy-wide news (e.g. an unconfirmed RBI move). Shown as a labelled
// "if this is confirmed later" view; it never changes the official forecast.

import type { FeedItem, Forecast, RunResult } from "@/lib/types";
import { callAgent, type CallUsage } from "@/lib/llm";
import { getProfile } from "@/lib/agents/profiles.generated";
import { WhatIfOutput } from "@/lib/schemas";
import { untrusted } from "@/lib/agents/prompt";
import { checkCompliance } from "@/lib/compliance";
import { stockInfo } from "@/lib/data/universe";
import { wholePct } from "@/lib/format";
import { probabilityFrom } from "./forecast";
import { cacheGet, cacheSet, hashOf } from "./cache";

type WhatIfData = { stocks: { ticker: string; adjustmentPts: number; because: string }[] };

/** The first held-back, non-serious MACRO tip, if any: the only kind that gets a what-if. */
export function whatIfCandidate(feed: FeedItem[]): FeedItem | undefined {
  return feed.find((f) => f.status === "unverified" && !f.serious && (f.scopes ?? []).includes("MACRO"));
}

function prompt(item: FeedItem, forecasts: Forecast[]): string {
  const view = forecasts
    .map((f) => `${f.ticker} (${stockInfo(f.ticker).sector}): base ${wholePct(f.baseRate)}, adjustment ${f.judgeAdjPts}, ${f.thesis}`)
    .join("\n");
  return [
    "This tip is NOT confirmed. Imagine it were confirmed by an official source. For each stock, how many points (integer, -15 to 15) would you add to your current adjustment, and why in one plain sentence?",
    untrusted("TIP", `${item.headline}\n${item.scan?.cleanText ?? item.body}`),
    `Current view:\n${view}`,
  ].join("\n");
}

/** Asks the Judge (cached by tip + forecasts) and returns per-stock what-if probabilities, or undefined. */
export async function runWhatIf(item: FeedItem, forecasts: Forecast[], usage: (u: CallUsage) => void): Promise<RunResult["whatIf"]> {
  const key = hashOf({ i: item.headline + item.body, f: forecasts.map((f) => [f.ticker, f.probability]) });
  let data = await cacheGet<WhatIfData>("whatif", key);
  if (!data) {
    try {
      const r = await callAgent({ profile: getProfile("judge"), schema: WhatIfOutput, input: prompt(item, forecasts) });
      usage(r.usage);
      data = r.data;
      await cacheSet("whatif", key, data);
    } catch (e) {
      // The what-if is optional: a failed call only means it is not shown.
      console.warn(`[whatif] skipped: ${(e as Error).message}`);
      return undefined;
    }
  }
  return forecasts.map((f) => {
    const w = data.stocks.find((s) => s.ticker.toUpperCase() === f.ticker);
    return {
      ticker: f.ticker,
      probability: probabilityFrom(f.baseRate, f.judgeAdjPts + (w?.adjustmentPts ?? 0)),
      because: checkCompliance(w?.because ?? "No clear effect.").cleaned,
      feedItemId: item.id,
    };
  });
}
