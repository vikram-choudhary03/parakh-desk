// Risk Officer (code, no LLM): sizes a ₹10,00,000 paper portfolio from the forecasts.
// Size ∝ edge (probability − 50%) ÷ volatility, then hard limits are enforced in order:
// 15% per stock, 35% per sector, at least 10% cash, and a 15% historical drawdown cap.

import type { Forecast, LimitCheck, Portfolio, Position, QuantStats, Ticker } from "@/lib/types";
import { stockInfo } from "@/lib/data/universe";
import { maxDrawdown } from "@/lib/quant/stats";
import { portfolioReturns, valuePath } from "./var";

export const CAPITAL = 1_000_000;
export const LIMITS = { stock: 0.15, sector: 0.35, minCash: 0.1, maxDrawdown: 0.15 } as const;
const SIZE_SCALE = 0.5; // half of edge/vol, a cautious sizing rule
/** Fewer 4-week windows than this (about 2 months of trading) is too little history to size a position. */
export const MIN_WINDOWS = 20;

type Series = Record<string, { date: string; close: number }[]>;

const pctTxt = (x: number) => `${Math.round(x * 1000) / 10}%`;

export function buildPortfolio(forecasts: Forecast[], quant: QuantStats[], series: Series): Portfolio {
  const q = new Map(quant.map((x) => [x.ticker, x]));
  let positions: Position[] = forecasts.map((f) => {
    const st = q.get(f.ticker);
    const vol = Math.max(Number.isFinite(st?.vol) ? st!.vol : 0.25, 0.05);
    const edge = f.probability - 0.5;
    const young = (st?.windows ?? 0) < MIN_WINDOWS;
    return {
      ticker: f.ticker,
      sector: stockInfo(f.ticker).sector,
      weight: young ? 0 : (Math.max(edge, 0) / vol) * SIZE_SCALE,
      rupees: 0,
      edge,
      vol,
      ...(young && edge > 0 ? { capped: "Not held: newly listed, too little price history to size safely" } : {}),
    };
  });

  // 1. Per-stock cap
  const overStock = positions.filter((p) => p.weight > LIMITS.stock);
  const maxStockBefore = Math.max(0, ...positions.map((p) => p.weight));
  for (const p of overStock) {
    p.capped = `Cut back from ${pctTxt(p.weight)} to ${pctTxt(LIMITS.stock)} (single-stock limit)`;
    p.weight = LIMITS.stock;
  }

  // 2. Per-sector cap
  const sectorSum = (ps: Position[]) =>
    ps.reduce<Record<string, number>>((m, p) => ((m[p.sector] = (m[p.sector] ?? 0) + p.weight), m), {});
  const sectorsBefore = sectorSum(positions);
  const sectorActions: string[] = [];
  for (const [sector, w] of Object.entries(sectorsBefore)) {
    if (w > LIMITS.sector) {
      const k = LIMITS.sector / w;
      for (const p of positions.filter((x) => x.sector === sector)) {
        p.weight *= k;
        p.capped = `${p.capped ? `${p.capped}; ` : ""}scaled down so ${sector} stays at ${pctTxt(LIMITS.sector)}`;
      }
      sectorActions.push(`${sector} cut back from ${pctTxt(w)} to ${pctTxt(LIMITS.sector)}`);
    }
  }

  // 3. Minimum cash
  const investedBefore = positions.reduce((s, p) => s + p.weight, 0);
  let cashAction: string | undefined;
  if (investedBefore > 1 - LIMITS.minCash) {
    const k = (1 - LIMITS.minCash) / investedBefore;
    positions.forEach((p) => (p.weight *= k));
    cashAction = `All positions scaled down to keep ${pctTxt(LIMITS.minCash)} in cash`;
  }

  // 4. Historical drawdown cap
  const mddOf = (ps: Position[]) => maxDrawdown(valuePath(portfolioReturns(ps, series)));
  const mddBefore = mddOf(positions);
  let mdd = mddBefore;
  let ddAction: string | undefined;
  if (mdd > LIMITS.maxDrawdown) {
    for (let i = 0; i < 6 && mdd > LIMITS.maxDrawdown; i++) {
      const k = (LIMITS.maxDrawdown / mdd) * 0.98;
      positions.forEach((p) => (p.weight *= k));
      mdd = mddOf(positions);
    }
    ddAction = `Positions scaled down: the mix would have fallen ${pctTxt(mddBefore)} at its worst in the last 2 years`;
  }

  positions = positions
    // Round DOWN so rounding can never push a weight over its limit.
    .map((p) => ({ ...p, weight: Math.floor(p.weight * 10000 + 1e-9) / 10000 }))
    .map((p) => ({ ...p, rupees: Math.round(p.weight * CAPITAL) }));
  const invested = positions.reduce((s, p) => s + p.weight, 0);
  const sectorWeights = sectorSum(positions);
  const maxStock = Math.max(0, ...positions.map((p) => p.weight));
  const maxSector = Math.max(0, ...Object.values(sectorWeights));

  const checks: LimitCheck[] = [
    {
      rule: `No single stock above ${pctTxt(LIMITS.stock)}`,
      why: "so one bad surprise can't sink the whole portfolio",
      limit: LIMITS.stock,
      value: maxStock,
      ok: maxStock <= LIMITS.stock + 1e-9,
      action: overStock.length
        ? `${overStock.map((p) => p.ticker).join(", ")} cut back from up to ${pctTxt(maxStockBefore)}`
        : undefined,
    },
    {
      rule: `No sector above ${pctTxt(LIMITS.sector)}`,
      why: "so one industry's bad news can't hit everything at once",
      limit: LIMITS.sector,
      value: maxSector,
      ok: maxSector <= LIMITS.sector + 1e-9,
      action: sectorActions.length ? sectorActions.join("; ") : undefined,
    },
    {
      rule: `Keep at least ${pctTxt(LIMITS.minCash)} in cash`,
      why: "so there is money left if prices drop",
      limit: LIMITS.minCash,
      value: 1 - invested,
      ok: 1 - invested >= LIMITS.minCash - 1e-9,
      action: cashAction,
    },
    {
      rule: `Worst past fall under ${pctTxt(LIMITS.maxDrawdown)}`,
      why: "so the mix would not have lost more than this at its worst in the last 2 years",
      limit: LIMITS.maxDrawdown,
      value: mdd,
      ok: mdd <= LIMITS.maxDrawdown + 1e-6,
      action: ddAction,
    },
  ];

  return {
    capital: CAPITAL,
    cash: Math.round((1 - invested) * CAPITAL),
    positions,
    sectorWeights,
    checks,
    histMaxDrawdown: mdd,
  };
}

export function tickersOf(p: Portfolio): Ticker[] {
  return p.positions.map((x) => x.ticker);
}
