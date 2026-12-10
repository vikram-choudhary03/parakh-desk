// Portfolio value path and 95% one-day historical Value at Risk (VaR: the one-day loss
// that was exceeded on only 5% of past days).

import type { Portfolio } from "@/lib/types";

type Series = Record<string, { date: string; close: number }[]>;

/** Daily value of the portfolio over history, holding today's weights (rebalanced daily). */
export function portfolioReturns(weights: { ticker: string; weight: number }[], series: Series): number[] {
  const active = weights.filter((w) => w.weight > 0 && series[w.ticker]?.length);
  if (!active.length) return [];
  const maps = active.map((w) => new Map(series[w.ticker].map((p) => [p.date, p.close])));
  const dates = series[active[0].ticker]
    .map((p) => p.date)
    .filter((d) => maps.every((m) => m.has(d)))
    .sort();
  const rets: number[] = [];
  for (let i = 1; i < dates.length; i++) {
    let r = 0;
    active.forEach((w, k) => {
      r += w.weight * (maps[k].get(dates[i])! / maps[k].get(dates[i - 1])! - 1);
    });
    rets.push(r); // cash earns 0 in this simple model
  }
  return rets;
}

export function valuePath(returns: number[]): number[] {
  const v = [1];
  for (const r of returns) v.push(v[v.length - 1] * (1 + r));
  return v;
}

export function historicalVar95(returns: number[]): number {
  if (returns.length < 20) return 0;
  const sorted = [...returns].sort((a, b) => a - b);
  const idx = Math.floor(0.05 * sorted.length);
  return Math.max(0, -sorted[idx]);
}

export function portfolioVar95(p: Portfolio, series: Series): { pct: number; rupees: number } {
  const rets = portfolioReturns(p.positions, series);
  const pct = historicalVar95(rets);
  return { pct, rupees: pct * p.capital };
}
