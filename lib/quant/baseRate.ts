// Base rate: how often has this stock beaten NIFTY 50 over 20-trading-day (≈4-week)
// windows? Computed in code from real prices, so the LLM Judge can only adjust it.

import { align, clip, type Point } from "./stats";

export const HORIZON = 20;
const SHRINK_K = 8; // pseudo-observations at 50%, pulls small samples toward a coin flip
const MOMENTUM_WEIGHT = 0.4;
const MOMENTUM_CAP = 0.05;

export interface BaseRateResult {
  baseRate: number; // 0.2..0.8
  rawRate: number; // un-shrunk share of winning windows
  windows: number;
  momentum20d: number; // stock return minus index return over the last 20 days
}

/** Core estimator on aligned close arrays (used by the backtest too). */
export function estimate(stock: number[], index: number[]): BaseRateResult {
  const n = Math.min(stock.length, index.length);
  let wins = 0;
  let windows = 0;
  for (let i = 0; i + HORIZON < n; i++) {
    const rs = stock[i + HORIZON] / stock[i] - 1;
    const ri = index[i + HORIZON] / index[i] - 1;
    windows++;
    if (rs > ri) wins++;
  }
  const rawRate = windows ? wins / windows : 0.5;
  // Overlapping windows are not independent: about windows/HORIZON independent samples.
  const nEff = windows / HORIZON;
  const shrunk = (rawRate * nEff + 0.5 * SHRINK_K) / (nEff + SHRINK_K);
  let momentum20d = 0;
  if (n > HORIZON) {
    momentum20d =
      stock[n - 1] / stock[n - 1 - HORIZON] - 1 - (index[n - 1] / index[n - 1 - HORIZON] - 1);
  }
  const nudge = clip(momentum20d * MOMENTUM_WEIGHT, -MOMENTUM_CAP, MOMENTUM_CAP);
  return { baseRate: clip(shrunk + nudge, 0.2, 0.8), rawRate, windows, momentum20d };
}

export function baseRate(stock: Point[], index: Point[]): BaseRateResult {
  const { a, b } = align(stock, index);
  return estimate(a, b);
}
