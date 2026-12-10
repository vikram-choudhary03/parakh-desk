// Fallback data: a real snapshot of NSE (and Yahoo) data fetched from a home connection
// by scripts/snapshot-nse.ts. Used only when a live call fails (e.g. NSE blocks cloud IPs).
// Evidence built from it is labelled origin "snapshot" with the original fetch time.

import type { Ticker } from "@/lib/types";
import type { NseCorpActions, NseIndexQuote, NsePerformance, NseQuote, NseVolatility, NseVsIndex } from "./nseMcp";
import type { CorpInfo } from "./nseFilings";
import type { Fundamentals, DailyClose } from "./yahoo";
import raw from "@/data/nse-snapshot/snapshot.json";

export interface TickerSnapshot {
  quote?: NseQuote;
  vsIndex?: NseVsIndex;
  volatility?: NseVolatility;
  performance?: NsePerformance;
  corpActions?: NseCorpActions;
  corpInfo?: CorpInfo;
  announcements?: { subject: string; date: string; url: string; text?: string }[];
  fundamentals?: Fundamentals;
  series?: DailyClose[];
}

export interface Snapshot {
  fetchedAt: string;
  index?: NseIndexQuote;
  indexSeries?: DailyClose[];
  tickers: Partial<Record<Ticker, TickerSnapshot>>;
}

const snapshot = raw as unknown as Snapshot;

export function getSnapshot(): Snapshot {
  return snapshot;
}

export function tickerSnapshot(t: Ticker): TickerSnapshot | undefined {
  return snapshot.tickers?.[t];
}
