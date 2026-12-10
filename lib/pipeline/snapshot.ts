// Frozen base snapshot per session: the first run stores its gathered market data, and
// re-runs reuse it, so the only thing that changes between runs is the feed.
import type { Ticker } from "@/lib/types";
import { gatherEvidence } from "@/lib/data/gather";
import { kvGet, kvSet } from "@/lib/store/redis";

export type Gathered = Awaited<ReturnType<typeof gatherEvidence>>;
interface Frozen {
  tickers: Ticker[];
  at: string;
  data: Gathered;
}

const TTL = 60 * 60 * 24;

export async function frozenGather(
  sessionId: string,
  tickers: Ticker[],
  refresh: boolean,
): Promise<{ data: Gathered; reused: boolean; at: string }> {
  const key = `snap:${sessionId}`;
  if (!refresh) {
    const prev = await kvGet<Frozen>(key);
    if (prev && tickers.every((t) => prev.tickers.includes(t))) {
      return { data: prev.data, reused: true, at: prev.at };
    }
  }
  const data = await gatherEvidence(tickers);
  const at = new Date().toISOString();
  await kvSet(key, { tickers, at, data } satisfies Frozen, TTL);
  return { data, reused: false, at };
}
