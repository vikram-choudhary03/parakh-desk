// Forecast ledger: every committed forecast is saved with its start prices and resolve date,
// so it can be scored later (Brier score) when the 4 weeks are up.
import type { Forecast } from "@/lib/types";
import { kvGet, kvSet } from "@/lib/store/redis";

export interface LedgerEntry {
  runId: string;
  ticker: string;
  probability: number;
  createdAt: string;
  resolveOn: string;
  startPrices: { stock: number; index: number };
  outcome?: 0 | 1;
}

const KEY = (sessionId: string) => `ledger:${sessionId}`;

export async function appendLedger(sessionId: string, runId: string, forecasts: Forecast[]): Promise<void> {
  const prev = (await kvGet<LedgerEntry[]>(KEY(sessionId))) ?? [];
  const add = forecasts.map((f) => ({
    runId,
    ticker: f.ticker,
    probability: f.probability,
    createdAt: f.createdAt,
    resolveOn: f.resolveOn,
    startPrices: f.startPrices,
  }));
  await kvSet(KEY(sessionId), [...prev, ...add].slice(-200), 60 * 60 * 24 * 60);
}

export async function readLedger(sessionId: string): Promise<LedgerEntry[]> {
  return (await kvGet<LedgerEntry[]>(KEY(sessionId))) ?? [];
}

/** Mean Brier score of resolved entries (lower is better; a coin flip scores 0.25). */
export function brier(entries: LedgerEntry[]): number | null {
  const done = entries.filter((e) => e.outcome !== undefined);
  if (!done.length) return null;
  return done.reduce((s, e) => s + (e.probability - (e.outcome as number)) ** 2, 0) / done.length;
}
