// Yahoo Finance via yahoo-finance2 v4 (the Node equivalent of yfinance).
// Used for the split-adjusted 2-year daily series and company fundamentals.

import YahooFinance from "yahoo-finance2";
import { cached, withTimeout } from "./cache";

const yf = new YahooFinance({ suppressNotices: ["yahooSurvey"] });
const TIMEOUT_MS = 6000;

export interface DailyClose {
  date: string; // YYYY-MM-DD
  close: number; // adjusted close
}

export function yahooUrl(symbol: string): string {
  return `https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}`;
}

export function getDailySeries(symbol: string, years = 2): Promise<DailyClose[]> {
  return cached(`yahoo-chart:${symbol}:${years}`, async () => {
    const period1 = new Date(Date.now() - years * 365.25 * 86400_000 - 10 * 86400_000);
    const chart = await withTimeout(
      yf.chart(symbol, { period1, interval: "1d" }),
      TIMEOUT_MS,
      `Yahoo chart ${symbol}`,
    );
    return chart.quotes
      .filter((q) => (q.adjclose ?? q.close) != null)
      .map((q) => ({
        date: new Date(q.date).toISOString().slice(0, 10),
        close: Number(q.adjclose ?? q.close),
      }));
  });
}

export interface Fundamentals {
  trailingPE?: number;
  priceToBook?: number;
  returnOnEquity?: number;
  profitMargins?: number;
  revenueGrowth?: number;
  earningsGrowth?: number;
  dividendYield?: number;
  debtToEquity?: number;
  marketCap?: number;
}

/** Company sector and industry from Yahoo's profile, cached for a day. */
export function getProfile(symbol: string): Promise<{ sector?: string; industry?: string }> {
  return cached(
    `yahoo-profile:${symbol}`,
    async () => {
      const q = await withTimeout(yf.quoteSummary(symbol, { modules: ["assetProfile"] }), TIMEOUT_MS, `Yahoo profile ${symbol}`);
      return { sector: q.assetProfile?.sector ?? undefined, industry: q.assetProfile?.industry ?? undefined };
    },
    24 * 60 * 60 * 1000,
  );
}

export function getFundamentals(symbol: string): Promise<Fundamentals> {
  return cached(`yahoo-qs:${symbol}`, async () => {
    const q = await withTimeout(
      yf.quoteSummary(symbol, { modules: ["financialData", "defaultKeyStatistics", "summaryDetail"] }),
      TIMEOUT_MS,
      `Yahoo quoteSummary ${symbol}`,
    );
    return {
      trailingPE: q.summaryDetail?.trailingPE ?? undefined,
      priceToBook: q.defaultKeyStatistics?.priceToBook ?? undefined,
      returnOnEquity: q.financialData?.returnOnEquity ?? undefined,
      profitMargins: q.financialData?.profitMargins ?? undefined,
      revenueGrowth: q.financialData?.revenueGrowth ?? undefined,
      earningsGrowth: q.financialData?.earningsGrowth ?? undefined,
      dividendYield: q.summaryDetail?.dividendYield ?? undefined,
      debtToEquity: q.financialData?.debtToEquity ?? undefined,
      marketCap: q.summaryDetail?.marketCap ?? undefined,
    };
  });
}
