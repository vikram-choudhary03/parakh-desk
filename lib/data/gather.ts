// Scout's data step: pull every real source for the chosen tickers in parallel and turn
// it into evidence passages plus the numbers Quant needs. Live first; the saved real NSE
// snapshot only when a live call fails.

import type { EvidenceItem, QuantStats, SourceHealth, Ticker } from "@/lib/types";
import { INDEX_YAHOO, stockInfo } from "./universe";
import { nse, type NseIndexQuote } from "./nseMcp";
import { getAnnouncements, getCorpInfo } from "./nseFilings";
import { getDailySeries, getFundamentals, type DailyClose } from "./yahoo";
import { searchNews } from "./news";
import { getSnapshot, tickerSnapshot } from "./snapshot";
import { assignIds } from "@/lib/evidence/store";
import {
  announcementPassages, corpActionPassages, filingPassages, fundamentalsPassage,
  indexPassage, newsPassages, performancePassage, quotePassage, vsIndexPassage,
} from "@/lib/evidence/passages";
import { baseRate } from "@/lib/quant/baseRate";
import { backtestBrier, pooledBrier } from "@/lib/quant/backtest";
import { align, annualVol, betaCorr } from "@/lib/quant/stats";

export const SOURCE_KEYS = {
  nseLive: "NSE MCP (live quotes)",
  nseEod: "NSE MCP (end-of-day)",
  nseFilings: "NSE filings",
  yahoo: "Yahoo Finance",
  news: "Google News",
} as const;

type Draft = Omit<EvidenceItem, "id">;
type Outcome = "live" | "snapshot" | "failed";

export interface GatherResult {
  evidence: EvidenceItem[];
  quant: QuantStats[];
  series: Record<string, { date: string; close: number }[]>;
  sourcesHealth: Record<string, SourceHealth>;
  backtest: { brier: number; coinFlip: 0.25; windows: number };
}

/** Try live; on failure use the snapshot value if there is one. */
async function liveOrSnapshot<T>(live: () => Promise<T>, snap: T | undefined): Promise<{ value?: T; outcome: Outcome }> {
  try {
    return { value: await live(), outcome: "live" };
  } catch {
    return snap !== undefined && snap !== null ? { value: snap, outcome: "snapshot" } : { outcome: "failed" };
  }
}

function merge(health: Record<string, Outcome[]>, key: string, o: Outcome) {
  (health[key] ??= []).push(o);
}

function summarise(outcomes: Outcome[] | undefined): SourceHealth {
  if (!outcomes?.length) return "failed";
  if (outcomes.every((o) => o === "live")) return "live";
  if (outcomes.some((o) => o !== "failed")) return "snapshot";
  return "failed";
}

export async function gatherEvidence(
  tickers: Ticker[],
  opts: { signal?: AbortSignal } = {},
): Promise<GatherResult> {
  void opts;
  const now = new Date().toISOString();
  const snap = getSnapshot();
  const snapAt = snap.fetchedAt;
  const from = new Date(Date.now() - 365 * 86400_000).toISOString().slice(0, 10);
  const to = now.slice(0, 10);
  const health: Record<string, Outcome[]> = {};
  const drafts: Draft[] = [];
  const series: Record<string, DailyClose[]> = {};

  const at = (o: Outcome) => (o === "snapshot" ? snapAt : now);
  const org = (o: Outcome): EvidenceItem["origin"] => (o === "snapshot" ? "snapshot" : "live");

  // Index (macro) data
  const indexTask = (async () => {
    const [iq, iser] = await Promise.all([
      liveOrSnapshot<NseIndexQuote>(() => nse.indexQuote("NIFTY 50"), snap.index),
      liveOrSnapshot<DailyClose[]>(() => getDailySeries(INDEX_YAHOO), snap.indexSeries),
    ]);
    merge(health, SOURCE_KEYS.nseLive, iq.outcome);
    merge(health, SOURCE_KEYS.yahoo, iser.outcome);
    if (iq.value) drafts.push(indexPassage(iq.value, at(iq.outcome), org(iq.outcome)));
    if (iser.value) series.NIFTY = iser.value;
    return iq.value;
  })();

  const perTicker = tickers.map(async (t) => {
    const info = stockInfo(t);
    const ts = tickerSnapshot(t);
    const [quote, vsIdx, vol, perf, ca, corp, anns, fund, ser, news] = await Promise.all([
      liveOrSnapshot(() => nse.quote(t), ts?.quote),
      liveOrSnapshot(() => nse.vsIndex(t), ts?.vsIndex),
      liveOrSnapshot(() => nse.volatility(t), ts?.volatility),
      liveOrSnapshot(() => nse.performance(t), ts?.performance),
      liveOrSnapshot(() => nse.corporateActions(t, from, to), ts?.corpActions),
      liveOrSnapshot(() => getCorpInfo(t), ts?.corpInfo),
      liveOrSnapshot(() => getAnnouncements(t), ts?.announcements),
      liveOrSnapshot(() => getFundamentals(info.yahoo), ts?.fundamentals),
      liveOrSnapshot(() => getDailySeries(info.yahoo), ts?.series),
      liveOrSnapshot(() => searchNews(`"${info.newsQuery}" when:7d`, 8), undefined),
    ]);
    merge(health, SOURCE_KEYS.nseLive, quote.outcome);
    for (const o of [vsIdx, vol, perf, ca]) merge(health, SOURCE_KEYS.nseEod, o.outcome);
    for (const o of [corp, anns]) merge(health, SOURCE_KEYS.nseFilings, o.outcome);
    for (const o of [fund, ser]) merge(health, SOURCE_KEYS.yahoo, o.outcome);
    merge(health, SOURCE_KEYS.news, news.outcome);

    if (ser.value) series[t] = ser.value;
    const yahooLast = ser.value?.at(-1)?.close;
    // A malformed reply from one source must only skip that evidence item, never fail the run.
    const add = (label: string, build: () => Omit<EvidenceItem, "id"> | Omit<EvidenceItem, "id">[] | null | undefined) => {
      try {
        const out = build();
        if (Array.isArray(out)) drafts.push(...out);
        else if (out) drafts.push(out);
      } catch (e) {
        console.warn(`[gather] skipped ${label} for ${t}: ${(e as Error).message}`);
      }
    };
    if (quote.value) add("quote", () => quotePassage(t, quote.value!, at(quote.outcome), org(quote.outcome), yahooLast));
    if (vsIdx.value) add("vs-index", () => vsIndexPassage(t, vsIdx.value!, vol.value, at(vsIdx.outcome), org(vsIdx.outcome)));
    if (perf.value) add("performance", () => performancePassage(t, perf.value!, at(perf.outcome), org(perf.outcome)));
    if (fund.value) {
      add("fundamentals", () => {
        const f = fundamentalsPassage(t, info.yahoo, fund.value!, at(fund.outcome));
        if (f) f.origin = org(fund.outcome);
        return f;
      });
    }
    if (corp.value) add("filings", () => filingPassages(t, corp.value!, at(corp.outcome), org(corp.outcome)));
    if (anns.value) add("announcements", () => announcementPassages(t, anns.value!, at(anns.outcome), org(anns.outcome)));
    if (ca.value) add("corp-actions", () => corpActionPassages(t, ca.value!, at(ca.outcome), org(ca.outcome)));
    if (news.value) add("news", () => newsPassages(t, news.value!, now));

    return { t, quote: quote.value, vsIdx: vsIdx.value, vol: vol.value };
  });

  const [indexQuote, rows] = await Promise.all([indexTask, Promise.all(perTicker)]);

  // Quant stats per ticker (code only)
  const indexSeries = series.NIFTY ?? [];
  const quant: QuantStats[] = [];
  const backtests: { brier: number; windows: number }[] = [];
  for (const r of rows) {
    const s = series[r.t] ?? [];
    const br = baseRate(s, indexSeries);
    const al = align(s, indexSeries);
    const computed = betaCorr(al.a, al.b);
    // Newly listed stocks: NSE may send empty or non-numeric stats. Fall back to computed
    // values, then to neutral defaults, so a number is never NaN downstream.
    const finite = (x: unknown): number | undefined => (typeof x === "number" && Number.isFinite(x) ? x : undefined);
    const nseVol = finite(r.vol?.annualized_volatility_pct);
    const ownVol = annualVol(al.a);
    quant.push({
      ticker: r.t,
      baseRate: br.baseRate,
      momentum20d: finite(br.momentum20d) ?? 0,
      vol: nseVol && nseVol > 0 ? nseVol / 100 : Number.isFinite(ownVol) && ownVol > 0 ? ownVol : 0.25,
      beta: finite(r.vsIdx?.beta) ?? finite(computed.beta) ?? 1,
      correlation: finite(r.vsIdx?.correlation) ?? finite(computed.correlation) ?? 0,
      lastClose: r.quote?.stock.lastTradedPrice ?? al.a.at(-1) ?? 0,
      indexLastClose: indexQuote?.index.last ?? al.b.at(-1) ?? 0,
      windows: br.windows,
    });
    if (s.length && indexSeries.length) backtests.push(backtestBrier(s, indexSeries));
  }

  // Stable order: macro first, then tickers in the order asked.
  const order = new Map<string, number>([["MACRO", -1], ...tickers.map((t, i) => [t, i] as [string, number])]);
  drafts.sort((a, b) => (order.get(a.ticker) ?? 99) - (order.get(b.ticker) ?? 99));

  const sourcesHealth: Record<string, SourceHealth> = {};
  for (const k of Object.values(SOURCE_KEYS)) sourcesHealth[k] = summarise(health[k]);

  return {
    evidence: assignIds(drafts),
    quant,
    series,
    sourcesHealth,
    backtest: pooledBrier(backtests),
  };
}
