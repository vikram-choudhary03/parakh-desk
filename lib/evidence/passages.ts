// Code-templated evidence passages. Structured data becomes short sentences with the
// numbers written as plain digits, so the citation validator can check every number.

import type { EvidenceItem, Scope, Tier } from "@/lib/types";
import { clip600 } from "./store";
import type { NseCorpActions, NseIndexQuote, NsePerformance, NseQuote, NseVolatility, NseVsIndex } from "@/lib/data/nseMcp";
import { NSE_INDEX_URL, nseQuoteUrl } from "@/lib/data/nseMcp";
import type { CorpInfo } from "@/lib/data/nseFilings";
import { announcementsPageUrl, corpInfoUrl } from "@/lib/data/nseFilings";
import type { Fundamentals } from "@/lib/data/yahoo";
import { yahooUrl } from "@/lib/data/yahoo";
import type { NewsHit } from "@/lib/data/news";
import { tierForOutlet } from "@/lib/guard/trust";

type Draft = Omit<EvidenceItem, "id">;
type Origin = EvidenceItem["origin"];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Plain digits, no grouping commas, no trailing zeros: 1132.50 -> "1132.5". */
export function num(x: number | null | undefined, dp = 2): string {
  if (x == null || !Number.isFinite(x)) return "n/a";
  return String(Number(x.toFixed(dp)));
}
export function pct(fraction: number | null | undefined, dp = 2): string {
  return fraction == null ? "n/a" : `${num(fraction * 100, dp)}%`;
}

/** "2026-12-09" or ISO -> "9 Dec 2026". NSE strings like "09-Dec-2026 15:40:00" are kept readable. */
export function niceDate(s: string | undefined): string {
  if (!s) return "";
  const nse = /^(\d{1,2})[- ]([A-Za-z]{3})[- ](\d{4})/.exec(s);
  if (nse) return `${Number(nse[1])} ${nse[2]} ${nse[3]}`;
  const d = new Date(s.length === 10 ? `${s}T00:00:00Z` : s);
  if (Number.isNaN(d.getTime())) return s;
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function item(
  ticker: Scope,
  kind: EvidenceItem["kind"],
  source: string,
  url: string,
  tier: Tier,
  passages: string[],
  fetchedAt: string,
  origin: Origin,
  asOf?: string,
): Draft {
  return {
    ticker, kind, source, url, tier, fetchedAt, origin, asOf,
    passages: passages.filter(Boolean).map(clip600),
    status: "admitted",
  };
}

export function quotePassage(t: Scope, q: NseQuote, fetchedAt: string, origin: Origin, yahooClose?: number): Draft {
  const s = q.stock;
  const passages = [
    `${s.symbol} last traded at ${num(s.lastTradedPrice)} rupees on NSE (as of ${niceDate(s.latestTimestamp)}), a change of ${num(s.perChange)}% from the previous close of ${num(s.preClosePrice)}.`,
    `${s.symbol} has a 52-week range of ${num(s.fiftyTwoWeekLow)} to ${num(s.fiftyTwoWeekHigh)} rupees and moved ${num(s.perChange30d)}% over the last 30 days.`,
  ];
  if (yahooClose && s.lastTradedPrice > 0) {
    const diff = Math.abs(yahooClose / s.lastTradedPrice - 1);
    if (diff > 0.02)
      passages.push(
        `Data check: Yahoo Finance's last close (${num(yahooClose)}) differs from NSE's price by ${num(diff * 100, 1)}%; Parakh uses the NSE price.`,
      );
  }
  return item(t, "quote", "NSE MCP · cm_get_stock_quote", nseQuoteUrl(s.symbol), "T1", passages, fetchedAt, origin, q.updatedAt);
}

export function indexPassage(q: NseIndexQuote, fetchedAt: string, origin: Origin): Draft {
  const i = q.index;
  const c = i.comparisons ?? {};
  const parts = [
    `NIFTY 50 stood at ${num(i.last)} on ${niceDate(q.nseTimestamp)}, a change of ${num(i.percChange)}% from the previous close of ${num(i.previousClose)}.`,
  ];
  const cmp: string[] = [];
  if (c.oneWeekAgo) cmp.push(`${num(c.oneWeekAgo.changePct)}% over one week`);
  if (c.oneMonthAgo) cmp.push(`${num(c.oneMonthAgo.changePct)}% over one month`);
  if (c.oneYearAgo) cmp.push(`${num(c.oneYearAgo.changePct)}% over one year`);
  if (cmp.length) parts.push(`NIFTY 50 has moved ${cmp.join(", ")}; its 52-week range is ${num(i.yearLow)} to ${num(i.yearHigh)}.`);
  return item("MACRO", "macro", "NSE MCP · cm_get_index_quote", NSE_INDEX_URL, "T1", parts, fetchedAt, origin);
}

export function vsIndexPassage(t: Scope, v: NseVsIndex, vol: NseVolatility | undefined, fetchedAt: string, origin: Origin): Draft {
  const passages = [
    `Over the ${v.months} months from ${niceDate(v.base_date)} to ${niceDate(v.date)}, ${v.stock.symbol} returned ${num(v.stock.return_pct)}% while the Nifty 50 returned ${num(v.index.return_pct)}%, a difference of ${num(v.outperformance_pct_points)} percentage points.`,
    `${v.stock.symbol}'s beta to the Nifty 50 over that period was ${num(v.beta, 3)} and its correlation was ${num(v.correlation, 3)}, based on ${v.daily_observations} daily observations.`,
  ];
  if (vol)
    passages.push(
      `${vol.symbol}'s annualised volatility over the last ${vol.days_analysed} trading days was ${num(vol.annualized_volatility_pct)}% (daily ${num(vol.daily_volatility_pct)}%).`,
    );
  return item(t, "price_stats", "NSE MCP · get_stock_vs_index, get_volatility", nseQuoteUrl(v.stock.symbol), "T1", passages, fetchedAt, origin, v.date);
}

export function performancePassage(t: Scope, p: NsePerformance, fetchedAt: string, origin: Origin): Draft {
  const label: Record<string, string> = { "1W": "1 week", "1M": "1 month", "3M": "3 months", "6M": "6 months", "1Y": "1 year" };
  const parts = Object.entries(p.performance)
    .filter(([k]) => label[k])
    // Name the stock in every phrase so a quote like "X returned 7.43% over 1 month" is word-for-word.
    .map(([k, v]) => `${p.symbol} returned ${num(v.return_pct)}% over ${label[k]}`);
  return item(
    t, "price_stats", "NSE MCP · get_price_performance", nseQuoteUrl(p.symbol), "T1",
    [`Based on NSE end-of-day prices to ${niceDate(p.last_date)} (last close ${num(p.last_close)}): ${parts.join("; ")}.`],
    fetchedAt, origin, p.last_date,
  );
}

export function fundamentalsPassage(t: Scope, symbol: string, f: Fundamentals, fetchedAt: string): Draft | null {
  const a: string[] = [];
  if (f.trailingPE != null) a.push(`a trailing P/E of ${num(f.trailingPE)}`);
  if (f.priceToBook != null) a.push(`a price-to-book ratio of ${num(f.priceToBook)}`);
  const b: string[] = [];
  if (f.returnOnEquity != null) b.push(`return on equity of ${pct(f.returnOnEquity)}`);
  if (f.profitMargins != null) b.push(`a profit margin of ${pct(f.profitMargins)}`);
  if (f.revenueGrowth != null) b.push(`revenue growth of ${pct(f.revenueGrowth)} year on year`);
  if (f.earningsGrowth != null) b.push(`earnings growth of ${pct(f.earningsGrowth)} year on year`);
  if (f.dividendYield != null) b.push(`a dividend yield of ${pct(f.dividendYield)}`);
  if (!a.length && !b.length) return null;
  const passages: string[] = [];
  if (a.length) passages.push(`${t} trades at ${a.join(" and ")}, according to Yahoo Finance.`);
  if (b.length) passages.push(`${t} reports ${b.join(", ")}, according to Yahoo Finance.`);
  if (f.debtToEquity != null) passages.push(`${t}'s debt-to-equity figure on Yahoo Finance is ${num(f.debtToEquity)}.`);
  return item(t, "fundamentals", "Yahoo Finance · quoteSummary", yahooUrl(symbol), "T2", passages, fetchedAt, "live");
}

const lakhToCrore = (v: string | null | undefined) => (v == null || v === "" ? null : Number(v) / 100);

export function filingPassages(t: Scope, info: CorpInfo, fetchedAt: string, origin: Origin): Draft[] {
  const out: Draft[] = [];
  const symbol = String(t);
  const fr = info.financial_results?.data ?? [];
  if (fr.length) {
    const [cur, prev] = fr;
    const passages = [
      `In its filing for the quarter ended ${niceDate(cur.to_date)} (${cur.audited ?? ""}, ${cur.consolidated ?? ""}, filed ${niceDate(cur.re_broadcast_timestamp ?? undefined)}), ${symbol} reported total income of ${num(lakhToCrore(cur.income))} crore rupees, profit before tax of ${num(lakhToCrore(cur.reProLossBefTax))} crore rupees and profit after tax of ${num(lakhToCrore(cur.proLossAftTax))} crore rupees.`,
    ];
    if (cur.reDilEPS) passages.push(`${symbol}'s diluted earnings per share for the quarter ended ${niceDate(cur.to_date)} was ${num(Number(cur.reDilEPS))} rupees.`);
    if (prev?.proLossAftTax && cur.proLossAftTax) {
      const ch = Number(cur.proLossAftTax) / Number(prev.proLossAftTax) - 1;
      passages.push(
        `${symbol}'s profit after tax changed by ${num(ch * 100, 1)}% from ${num(lakhToCrore(prev.proLossAftTax))} crore rupees in the quarter ended ${niceDate(prev.to_date)} to ${num(lakhToCrore(cur.proLossAftTax))} crore rupees in the quarter ended ${niceDate(cur.to_date)}.`,
      );
    }
    out.push(item(t, "filing", "NSE filing · financial results", cur.xbrl_attachment || corpInfoUrl(symbol), "T1", passages, fetchedAt, origin, cur.to_date));
  }
  const sh = info.shareholdings_patterns?.data ?? {};
  const dates = Object.keys(sh);
  if (dates.length) {
    const promoter = (d: string) => {
      const row = sh[d].find((r) => Object.keys(r)[0]?.startsWith("Promoter"));
      return row ? Number(Object.values(row)[0]) : null;
    };
    const last = dates[dates.length - 1];
    const first = dates[0];
    const pl = promoter(last);
    const pf = promoter(first);
    if (pl != null)
      out.push(
        item(t, "filing", "NSE filing · shareholding pattern", corpInfoUrl(symbol), "T1",
          [`Promoter and promoter group holding in ${symbol} was ${num(pl)}% on ${niceDate(last)}${pf != null && first !== last ? `, compared with ${num(pf)}% on ${niceDate(first)}` : ""}.`],
          fetchedAt, origin, last),
      );
  }
  const bm = info.borad_meeting?.data?.[0];
  if (bm)
    out.push(
      item(t, "filing", "NSE filing · board meeting", announcementsPageUrl(symbol), "T1",
        [`NSE board meeting notice for ${symbol} (meeting on ${niceDate(bm.meetingdate)}): ${bm.purpose}`], fetchedAt, origin, bm.meetingdate),
    );
  return out;
}

export function announcementPassages(
  t: Scope,
  anns: { subject: string; date: string; url: string; text?: string }[],
  fetchedAt: string,
  origin: Origin,
  limit = 4,
): Draft[] {
  return anns.slice(0, limit).map((a) =>
    item(t, "filing", "NSE corporate announcement", a.url, "T1",
      [`NSE announcement for ${t} on ${niceDate(a.date)}, titled "${a.subject}": ${a.text ?? a.subject}`],
      fetchedAt, origin, a.date),
  );
}

export function corpActionPassages(t: Scope, ca: NseCorpActions, fetchedAt: string, origin: Origin): Draft[] {
  if (!ca.actions?.length) return [];
  const passages = ca.actions.slice(0, 4).map(
    (a) => `${ca.symbol} had a corporate action with ex-date ${niceDate(a.exDate)}: ${a.purpose} (type ${a.actionType}).`,
  );
  return [item(t, "corp_action", "NSE MCP · get_corporate_actions", nseQuoteUrl(ca.symbol), "T1", passages, fetchedAt, origin)];
}

export function newsPassages(t: Scope, hits: NewsHit[], fetchedAt: string, limit = 5): Draft[] {
  return hits.slice(0, limit).map((h) => {
    const tier = tierForOutlet(h.domain);
    const d: Draft = item(t, "news", `News · ${h.domain || "unknown outlet"}`, h.url, tier,
      [`Headline from ${h.domain || "an unknown outlet"} on ${niceDate(h.publishedAt)}: "${h.title}"`], fetchedAt, "live", h.publishedAt);
    // Only trusted outlets may support a forecast; others are kept but marked unverified.
    if (tier === "T3") d.status = "unverified";
    return d;
  });
}
