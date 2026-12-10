// The full NSE company list in the browser: loaded once from /api/stocks, then searched locally.

import { useEffect, useState } from "react";
import { basicInfo, isFeatured, registerStocks, stockInfo } from "@/lib/data/universe";
import { TICKERS } from "@/lib/types";

/** [symbol, company name] */
export type StockRow = [string, string];

let loading: Promise<StockRow[]> | null = null;

/** Loads the list once per page. On failure it returns the quick picks and tries again next time. */
export function loadStockList(): Promise<StockRow[]> {
  if (!loading) {
    loading = fetch("/api/stocks")
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const body = (await r.json()) as { rows: StockRow[] };
        return body.rows;
      })
      .catch(() => {
        loading = null;
        return TICKERS.map((t): StockRow => [t, stockInfo(t).name]);
      });
  }
  return loading;
}

/** The NSE list for a component, or null while it loads. */
export function useStockList(): StockRow[] | null {
  const [rows, setRows] = useState<StockRow[] | null>(null);
  useEffect(() => {
    let live = true;
    void loadStockList().then((r) => live && setRows(r));
    return () => {
      live = false;
    };
  }, []);
  return rows;
}

/** Brand names people use that differ from the listed company name. */
export const BRANDS: Record<string, string> = {
  zomato: "ETERNAL",
  blinkit: "ETERNAL",
  nykaa: "NYKAA",
  paytm: "PAYTM",
  "l&t": "LT",
  larsen: "LT",
  hul: "HINDUNILVR",
  kotak: "KOTAKBANK",
  mahindra: "M&M",
  "m&m": "M&M",
  lic: "LICI",
  irctc: "IRCTC",
  indigo: "INDIGO",
  "vodafone idea": "IDEA",
  "bajaj auto": "BAJAJ-AUTO",
  "hero motocorp": "HEROMOTOCO",
  "asian paints": "ASIANPAINT",
  "tata steel": "TATASTEEL",
  "tata power": "TATAPOWER",
  "hcl tech": "HCLTECH",
  "ola electric": "OLAELEC",
};

// Keeps Latin letters, digits, "&" and Devanagari (U+0900–U+097F); everything else becomes a space.
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9&ऀ-ॿ]+/g, " ").trim();

/** Finds companies by name, symbol or brand. Best matches first. Empty query gives nothing. */
export function searchStocks(rows: StockRow[], query: string, limit = 8): StockRow[] {
  const q = norm(query);
  if (!q) return [];
  const qSym = query.trim().toUpperCase();
  const brand = BRANDS[q];
  const scored: { row: StockRow; score: number }[] = [];
  for (const row of rows) {
    const [sym, name] = row;
    const n = norm(name);
    let score = 0;
    if (brand === sym) score = 120;
    else if (sym === qSym) score = 100;
    else if (n === q) score = 95;
    else if (n.startsWith(q)) score = 80;
    else if (sym.startsWith(qSym)) score = 70;
    else if (` ${n}`.includes(` ${q}`)) score = 60;
    else if (n.includes(q)) score = 40;
    if (!score) continue;
    if (isFeatured(sym)) score += 5; // familiar names first on a tie
    scored.push({ row, score: score - n.length / 1000 });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.row);
}

/** Remembers a picked company so its name shows while the desk researches it. */
export function rememberPick(row: StockRow): void {
  if (!isFeatured(row[0])) registerStocks([basicInfo(row[0], row[1])]);
}
