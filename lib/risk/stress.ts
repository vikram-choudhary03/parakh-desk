// Stress tests on the paper portfolio: market fall, RBI rate hike, weaker rupee, and
// 95% one-day historical VaR. Uses real betas plus the labelled sector assumptions.

import type { FeedItem, Portfolio, QuantStats, StressResult } from "@/lib/types";
import { ASSUMPTION_NOTE, INR_DOWN_5, RBI_HIKE_50BPS, type Sector } from "./sensitivities";
import { LIMITS } from "./portfolio";
import { portfolioVar95 } from "./var";
import { round as roundTo } from "@/lib/quant/stats";

type Series = Record<string, { date: string; close: number }[]>;

const round = (x: number, dp = 4) => roundTo(x, dp);

function hasEvent(feed: FeedItem[], type: string): boolean {
  return feed.some((f) => f.status === "admitted" && f.eventType === type);
}

export function runStress(portfolio: Portfolio, quant: QuantStats[], series: Series, feed: FeedItem[]): StressResult[] {
  const q = new Map(quant.map((x) => [x.ticker, x]));
  const cap = portfolio.capital;
  const limitRupees = LIMITS.maxDrawdown * cap;

  const build = (
    scenario: StressResult["scenario"],
    label: string,
    perTicker: (p: Portfolio["positions"][number]) => { move: number; driver: string },
    assumptionNote: string,
    eventInFeed?: boolean,
  ): StressResult => {
    const byTicker = portfolio.positions.map((p) => {
      const { move, driver } = perTicker(p);
      return { ticker: p.ticker, pnlPct: round(move), driver, w: p.weight };
    });
    const pnlPct = byTicker.reduce((s, b) => s + b.w * b.pnlPct, 0);
    const pnlRupees = Math.round(pnlPct * cap);
    return {
      scenario,
      label,
      pnlRupees,
      pnlPct: round(pnlPct),
      byTicker: byTicker.map(({ w: _w, ...rest }) => rest),
      breach: -pnlRupees > limitRupees,
      assumptionNote,
      eventInFeed,
    };
  };

  const market = build(
    "NIFTY_-10",
    "NIFTY 50 falls 10%",
    (p) => {
      const beta = q.get(p.ticker)?.beta ?? 1;
      return { move: -0.1 * beta, driver: `beta ${round(beta, 2)} to the index` };
    },
    "Each stock moves by its real 2-year beta to NIFTY 50 (from NSE data).",
  );

  const rbi = build(
    "RBI_+50BPS",
    "RBI raises the repo rate by 0.5%",
    (p) => {
      const s = RBI_HIKE_50BPS[p.sector as Sector] ?? { move: -0.01, why: "general rate sensitivity" };
      return { move: s.move, driver: s.why };
    },
    ASSUMPTION_NOTE,
    hasEvent(feed, "rate_hike"),
  );

  const inr = build(
    "INR_-5",
    "Rupee weakens 5% against the dollar",
    (p) => {
      const s = INR_DOWN_5[p.sector as Sector] ?? { move: -0.01, why: "general currency sensitivity" };
      return { move: s.move, driver: s.why };
    },
    ASSUMPTION_NOTE,
  );

  const v = portfolioVar95(portfolio, series);
  const varResult: StressResult = {
    scenario: "VAR_95",
    label: "A bad day (1 in 20)",
    pnlRupees: -Math.round(v.rupees),
    pnlPct: round(-v.pct),
    byTicker: [],
    breach: v.rupees > limitRupees,
    assumptionNote:
      "Value at Risk: on 95% of past days over 2 years, this mix lost less than this in one day.",
  };

  return [market, rbi, inr, varResult];
}
