// NSE's official MCP servers (no auth, streamable HTTP). We call tools with plain
// JSON-RPC over fetch: the servers answer tools/call without a session handshake,
// which keeps each call to one round trip (0.2–0.8 s).

import { cached, withTimeout } from "./cache";

export const NSE_MCP_LIVE = "https://mcp.nseindia.in/cmmkt/mcp";
export const NSE_MCP_EOD = "https://mcp.nseindia.in/bhavcopy/cm/mcp";
const TIMEOUT_MS = 4000;

let rpcId = 0;

export async function callNseTool<T = unknown>(
  server: string,
  name: string,
  args: Record<string, unknown>,
): Promise<T> {
  const res = await withTimeout(
    fetch(server, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method: "tools/call", params: { name, arguments: args } }),
    }),
    TIMEOUT_MS,
    `NSE MCP ${name}`,
  );
  if (!res.ok) throw new Error(`NSE MCP ${name} HTTP ${res.status}`);
  let raw = await res.text();
  if (!raw.trimStart().startsWith("{")) {
    // SSE framing: take the first data: line
    const line = raw.split("\n").find((l) => l.startsWith("data:"));
    if (!line) throw new Error(`NSE MCP ${name}: empty response`);
    raw = line.slice(5);
  }
  const msg = JSON.parse(raw) as {
    result?: { content?: { type: string; text?: string }[]; structuredContent?: unknown; isError?: boolean };
    error?: { message: string };
  };
  if (msg.error) throw new Error(`NSE MCP ${name}: ${msg.error.message}`);
  const result = msg.result;
  if (!result) throw new Error(`NSE MCP ${name}: no result`);
  if (result.isError) throw new Error(`NSE MCP ${name}: ${result.content?.[0]?.text ?? "tool error"}`);
  if (result.structuredContent) return result.structuredContent as T;
  const text = result.content?.find((c) => c.type === "text")?.text ?? "";
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`NSE MCP ${name}: non-JSON reply: ${text.slice(0, 120)}`);
  }
}

export interface NseQuote {
  updatedAt: string;
  stock: {
    symbol: string;
    openPrice: number;
    highPrice: number;
    lowPrice: number;
    preClosePrice: number;
    lastTradedPrice: number;
    change: number;
    perChange: number;
    volume: number;
    fiftyTwoWeekHigh: number;
    fiftyTwoWeekLow: number;
    perChange30d: number;
    latestTimestamp: string;
  };
}

export interface NseIndexQuote {
  nseTimestamp: string;
  index: {
    indexName: string;
    last: number;
    previousClose: number;
    change: number;
    percChange: number;
    yearHigh: number;
    yearLow: number;
    comparisons?: Record<string, { baseDate: string; baseValue: number; changePct: number }>;
  };
}

export interface NseVsIndex {
  date: string;
  base_date: string;
  months: number;
  stock: { symbol: string; base_close: number; close: number; return_pct: number };
  index: { index: string; base_close: number; close: number; return_pct: number };
  outperformance_pct_points: number;
  beta: number;
  correlation: number;
  daily_observations: number;
}

export interface NseVolatility {
  symbol: string;
  days_analysed: number;
  daily_volatility_pct: number;
  annualized_volatility_pct: number;
}

export interface NseCorpActions {
  symbol: string;
  actions: { exDate: string; actionType: string; purpose: string; adjustmentFactor: number }[];
}

export interface NsePerformance {
  symbol: string;
  last_close: number;
  last_date: string;
  performance: Record<string, { start_date: string; start_price: number; return_pct: number }>;
}

const key = (n: string, a: unknown) => `nse-mcp:${n}:${JSON.stringify(a)}`;

export const nse = {
  quote: (symbol: string) =>
    cached(key("quote", symbol), () => callNseTool<NseQuote>(NSE_MCP_LIVE, "cm_get_stock_quote", { symbol }), 60_000),
  indexQuote: (indexName = "NIFTY 50") =>
    cached(key("index", indexName), () => callNseTool<NseIndexQuote>(NSE_MCP_LIVE, "cm_get_index_quote", { indexName }), 60_000),
  vsIndex: (symbol: string, months = 24) =>
    cached(key("vs", symbol), () =>
      callNseTool<NseVsIndex>(NSE_MCP_EOD, "get_stock_vs_index", { symbol, indexName: "Nifty 50", months, date: "" }),
    ),
  volatility: (symbol: string, days = 252) =>
    cached(key("vol", symbol), () => callNseTool<NseVolatility>(NSE_MCP_EOD, "get_volatility", { symbol, days })),
  corporateActions: (symbol: string, fromDate: string, toDate: string) =>
    cached(key("ca", [symbol, fromDate]), () =>
      callNseTool<NseCorpActions>(NSE_MCP_EOD, "get_corporate_actions", { symbol, fromDate, toDate }),
    ),
  performance: (symbol: string) =>
    cached(key("perf", symbol), () => callNseTool<NsePerformance>(NSE_MCP_EOD, "get_price_performance", { symbol })),
};

export function nseQuoteUrl(symbol: string): string {
  return `https://www.nseindia.com/get-quotes/equity?symbol=${encodeURIComponent(symbol)}`;
}
export const NSE_INDEX_URL = "https://www.nseindia.com/market-data/live-equity-market?symbol=NIFTY%2050";
