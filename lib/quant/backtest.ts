// Backtest of the base-rate model: at each past date, predict "beats NIFTY 50 over the
// next 20 trading days" using only the year of data before that date, then score the
// predictions with the Brier score (mean squared error of a probability; 0.25 = coin flip).

import { estimate, HORIZON } from "./baseRate";
import { align, type Point } from "./stats";

const LOOKBACK = 250;
const STEP = 5;

export function backtestBrier(
  stock: Point[],
  index: Point[],
): { brier: number; coinFlip: 0.25; windows: number } {
  const { a, b } = align(stock, index);
  let sum = 0;
  let windows = 0;
  for (let t = LOOKBACK; t + HORIZON < a.length; t += STEP) {
    const p = estimate(a.slice(t - LOOKBACK, t + 1), b.slice(t - LOOKBACK, t + 1)).baseRate;
    const outcome = a[t + HORIZON] / a[t] - 1 > b[t + HORIZON] / b[t] - 1 ? 1 : 0;
    sum += (p - outcome) ** 2;
    windows++;
  }
  return { brier: windows ? sum / windows : 0.25, coinFlip: 0.25, windows };
}

/** Pool several stocks' backtests into one score, weighted by window count. */
export function pooledBrier(
  results: { brier: number; windows: number }[],
): { brier: number; coinFlip: 0.25; windows: number } {
  const windows = results.reduce((s, r) => s + r.windows, 0);
  const brier = windows ? results.reduce((s, r) => s + r.brier * r.windows, 0) / windows : 0.25;
  return { brier, coinFlip: 0.25, windows };
}
