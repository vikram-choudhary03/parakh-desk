// What the desk knows about a company before research. Works in the browser and on the server.
// The ten quick picks carry Hindi names; every other NSE company is looked up live (lib/data/listed.ts)
// and registered here, so the rest of the code can read names and sectors without waiting.

import type { StockInfo, Ticker } from "@/lib/types";

export type { StockInfo };

const FEATURED: Record<string, StockInfo> = {
  RELIANCE: { ticker: "RELIANCE", name: "Reliance Industries", nameHi: "रिलायंस इंडस्ट्रीज़", sector: "Energy", yahoo: "RELIANCE.NS", newsQuery: "Reliance Industries" },
  TCS: { ticker: "TCS", name: "Tata Consultancy Services", nameHi: "टाटा कंसल्टेंसी सर्विसेज़", sector: "IT", yahoo: "TCS.NS", newsQuery: "TCS Tata Consultancy" },
  INFY: { ticker: "INFY", name: "Infosys", nameHi: "इन्फ़ोसिस", sector: "IT", yahoo: "INFY.NS", newsQuery: "Infosys" },
  HDFCBANK: { ticker: "HDFCBANK", name: "HDFC Bank", nameHi: "एचडीएफ़सी बैंक", sector: "Banks", yahoo: "HDFCBANK.NS", newsQuery: "HDFC Bank" },
  ICICIBANK: { ticker: "ICICIBANK", name: "ICICI Bank", nameHi: "आईसीआईसीआई बैंक", sector: "Banks", yahoo: "ICICIBANK.NS", newsQuery: "ICICI Bank" },
  SBIN: { ticker: "SBIN", name: "State Bank of India", nameHi: "भारतीय स्टेट बैंक", sector: "Banks", yahoo: "SBIN.NS", newsQuery: "State Bank of India SBI" },
  ITC: { ticker: "ITC", name: "ITC", nameHi: "आईटीसी", sector: "FMCG", yahoo: "ITC.NS", newsQuery: "ITC Ltd" },
  BHARTIARTL: { ticker: "BHARTIARTL", name: "Bharti Airtel", nameHi: "भारती एयरटेल", sector: "Telecom", yahoo: "BHARTIARTL.NS", newsQuery: "Bharti Airtel" },
  SUNPHARMA: { ticker: "SUNPHARMA", name: "Sun Pharmaceutical", nameHi: "सन फ़ार्मा", sector: "Pharma", yahoo: "SUNPHARMA.NS", newsQuery: "Sun Pharma" },
  MARUTI: { ticker: "MARUTI", name: "Maruti Suzuki", nameHi: "मारुति सुज़ुकी", sector: "Auto", yahoo: "MARUTI.NS", newsQuery: "Maruti Suzuki" },
};

/** The ten quick picks (kept under the old name for existing imports). */
export const UNIVERSE: Readonly<Record<string, StockInfo>> = FEATURED;

const registry = new Map<string, StockInfo>(Object.entries(FEATURED));

/** "TATA MOTORS LIMITED" -> "Tata Motors"; "Larsen & Toubro Limited" -> "Larsen & Toubro". */
export function cleanCompanyName(raw: string): string {
  let n = raw.trim().replace(/\s+/g, " ");
  n = n.replace(/\s*\b(limited|ltd\.?)$/i, "").trim();
  if (n === n.toUpperCase() && /[A-Z]{4,}/.test(n)) {
    n = n.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase());
  }
  return n || raw.trim();
}

/** Companies better known by a brand than by their listed name. */
const KNOWN_AS: Record<string, string> = {
  ETERNAL: "Zomato",
  NYKAA: "Nykaa",
  PAYTM: "Paytm",
  LICI: "LIC",
  INDIGO: "IndiGo",
  IRCTC: "IRCTC",
};

/** Basic facts for a symbol the desk has not looked up yet. */
export function basicInfo(ticker: Ticker, rawName?: string, sector = "Other"): StockInfo {
  const listed = rawName ? cleanCompanyName(rawName) : ticker;
  const brand = KNOWN_AS[ticker];
  const name = brand && !listed.toLowerCase().includes(brand.toLowerCase()) ? `${listed} (${brand})` : listed;
  return { ticker, name, sector, yahoo: `${ticker}.NS`, newsQuery: brand ?? (listed === ticker ? ticker : listed) };
}

/** Remembers looked-up companies (names, sector) so every screen and agent can read them. */
export function registerStocks(list: StockInfo[] | undefined): void {
  for (const s of list ?? []) {
    if (!s?.ticker) continue;
    const featured = FEATURED[s.ticker];
    registry.set(s.ticker, featured ?? s);
  }
}

/** Names, sector and lookup keys for any symbol. Never throws. */
export function stockInfo(ticker: Ticker): StockInfo {
  return registry.get(ticker) ?? basicInfo(ticker);
}

/** Display name in the chosen language (Hindi only where the desk has one). */
export function stockName(ticker: Ticker, lang: "en" | "hi" = "en"): string {
  const s = stockInfo(ticker);
  return lang === "hi" ? (s.nameHi ?? s.name) : s.name;
}

export const isFeatured = (t: string): boolean => t in FEATURED;

export const DEFAULT_TICKERS: Ticker[] = ["HDFCBANK", "SBIN", "TCS", "MARUTI", "ITC"];
export const INDEX_YAHOO = "^NSEI";
export const INDEX_NAME = "NIFTY 50";
