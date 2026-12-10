// Every company listed on NSE, from NSE's own published list (EQUITY_L.csv), refreshed daily.
// If NSE cannot be reached, the copy saved in nse-listed.json is used instead.
// resolveStocks() adds each company's sector from Yahoo Finance and registers it for the run.

import type { StockInfo, Ticker } from "@/lib/types";
import { basicInfo, isFeatured, registerStocks, stockInfo } from "./universe";
import { cached, withTimeout } from "./cache";
import { getProfile } from "./yahoo";
import saved from "./nse-listed.json";

export const NSE_EQUITY_LIST_URL = "https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv";

/** [symbol, company name] */
export type ListedRow = [string, string];

const DAY_MS = 24 * 60 * 60 * 1000;
const SERIES = new Set(["EQ", "BE", "BZ"]);

/** Parses NSE's EQUITY_L.csv into [symbol, name] rows (equity series only). */
export function parseEquityList(csv: string): ListedRow[] {
  const rows: ListedRow[] = [];
  for (const line of csv.split(/\r?\n/).slice(1)) {
    const [symbol, name, series] = line.split(",").map((x) => x?.trim());
    if (!symbol || !name || !SERIES.has(series ?? "")) continue;
    rows.push([symbol.toUpperCase(), name]);
  }
  return rows;
}

const savedRows = (saved as unknown as { rows: ListedRow[] }).rows;

/** The full NSE list: live when possible, else the saved copy. Never throws. */
export async function listedStocks(): Promise<{ rows: ListedRow[]; live: boolean }> {
  try {
    const rows = await cached(
      "nse-equity-list",
      async () => {
        const res = await withTimeout(fetch(NSE_EQUITY_LIST_URL, { headers: { "User-Agent": "Mozilla/5.0" } }), 6000, "NSE list");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const parsed = parseEquityList(await res.text());
        if (parsed.length < 1000) throw new Error(`only ${parsed.length} rows`);
        return parsed;
      },
      DAY_MS,
    );
    return { rows, live: true };
  } catch (e) {
    console.warn(`[listed] using saved NSE list: ${(e as Error).message}`);
    return { rows: savedRows, live: false };
  }
}

let index: { rows: ListedRow[]; bySymbol: Map<string, string> } | null = null;

async function lookupMap(): Promise<Map<string, string>> {
  const { rows } = await listedStocks();
  if (!index || index.rows !== rows) index = { rows, bySymbol: new Map(rows) };
  return index.bySymbol;
}

/** True if the symbol is listed on NSE (or is one of the quick picks). */
export async function isListed(ticker: string): Promise<boolean> {
  if (isFeatured(ticker)) return true;
  return (await lookupMap()).has(ticker);
}

/** Turns Yahoo's sector and industry into a short label a beginner can read. */
export function sectorLabel(sector?: string, industry?: string): string {
  const i = (industry ?? "").toLowerCase();
  const s = (sector ?? "").toLowerCase();
  if (i.includes("bank")) return "Banks";
  if (i.startsWith("auto") || i.includes("auto manufacturers") || i.includes("auto parts")) return "Auto";
  if (s === "technology" && (i.includes("information technology") || i.includes("software"))) return "IT";
  if (i.includes("drug") || i.includes("pharma")) return "Pharma";
  if (i.includes("telecom")) return "Telecom";
  if (s === "energy" || i.includes("oil") || i.includes("gas")) return "Energy";
  if (s === "consumer defensive") return "FMCG";
  if (s === "utilities") return "Power";
  if (s === "financial services") return "Finance";
  if (s === "healthcare") return "Healthcare";
  if (industry) return industry;
  if (sector) return sector;
  return "Other";
}

/**
 * Looks up names and sectors for the given symbols, registers them, and returns them.
 * Unknown symbols still get basic facts, so a run never fails here.
 */
export async function resolveStocks(tickers: Ticker[]): Promise<StockInfo[]> {
  const map = await lookupMap();
  const out = await Promise.all(
    tickers.map(async (t): Promise<StockInfo> => {
      if (isFeatured(t)) return stockInfo(t);
      const info = basicInfo(t, map.get(t));
      try {
        const p = await getProfile(info.yahoo);
        info.sector = sectorLabel(p.sector, p.industry);
      } catch (e) {
        console.warn(`[listed] no sector for ${t}: ${(e as Error).message}`);
        // Unknown sector: use the company itself, so unrelated stocks are never lumped together.
        info.sector = info.name;
      }
      return info;
    }),
  );
  registerStocks(out);
  return out;
}
