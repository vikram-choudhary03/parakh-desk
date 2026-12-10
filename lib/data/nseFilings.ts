// NSE corporate filings via the same endpoints the stock-nse-india library uses,
// called directly on www.nseindia.in (the library's hard-coded .com base URL now
// redirects and hangs). Credit: stock-nse-india (github.com/hi-imcodeman/stock-nse-india).

import type { Ticker } from "@/lib/types";
import { cached, withTimeout } from "./cache";

const BASE = "https://www.nseindia.in";
const TIMEOUT_MS = 4000;
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36",
  Accept: "application/json",
  Referer: `${BASE}/`,
};

async function nseGet<T>(path: string): Promise<T> {
  const res = await withTimeout(fetch(`${BASE}${path}`, { headers: HEADERS }), TIMEOUT_MS, `NSE ${path}`);
  if (!res.ok) throw new Error(`NSE ${path} HTTP ${res.status}`);
  return (await res.json()) as T;
}

export interface CorpInfo {
  latest_announcements?: { data: { symbol: string; broadcastdate: string; subject: string }[] };
  corporate_actions?: { data: { symbol: string; exdate: string; purpose: string }[] };
  shareholdings_patterns?: { data: Record<string, Record<string, string>[]> };
  financial_results?: {
    data: {
      to_date: string;
      income: string | null;
      proLossAftTax: string | null;
      reProLossBefTax: string | null;
      reDilEPS: string | null;
      audited: string | null;
      consolidated: string | null;
      re_broadcast_timestamp: string | null;
      xbrl_attachment: string | null;
    }[];
  };
  borad_meeting?: { data: { symbol: string; purpose: string; meetingdate: string }[] };
}

export function corpInfoUrl(symbol: string): string {
  return `${BASE}/api/top-corp-info?symbol=${encodeURIComponent(symbol)}&market=equities`;
}
export function announcementsPageUrl(symbol: string): string {
  return `https://www.nseindia.com/companies-listing/corporate-filings-announcements?symbol=${encodeURIComponent(symbol)}`;
}

export function getCorpInfo(symbol: Ticker): Promise<CorpInfo> {
  return cached(`nse-corp:${symbol}`, () =>
    nseGet<CorpInfo>(`/api/top-corp-info?symbol=${encodeURIComponent(symbol)}&market=equities`),
  );
}

interface RawAnnouncement {
  an_dt: string;
  desc: string;
  attchmntText?: string | null;
  attchmntFile?: string | null;
}

export function getAnnouncements(
  symbol: Ticker,
): Promise<{ subject: string; date: string; url: string; text?: string }[]> {
  return cached(`nse-ann:${symbol}`, async () => {
    const rows = await nseGet<RawAnnouncement[]>(
      `/api/corporate-announcements?index=equities&symbol=${encodeURIComponent(symbol)}`,
    );
    return (Array.isArray(rows) ? rows : []).slice(0, 40).map((r) => ({
      subject: r.desc,
      date: r.an_dt,
      url: r.attchmntFile || announcementsPageUrl(symbol),
      text: r.attchmntText ?? undefined,
    }));
  });
}
