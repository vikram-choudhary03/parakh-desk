import type { Ticker } from "@/lib/types";

export interface StockInfo {
  ticker: Ticker;
  name: string;
  nameHi: string;
  sector: "Banks" | "IT" | "Energy" | "FMCG" | "Telecom" | "Pharma" | "Auto";
  yahoo: string;
  newsQuery: string;
}

export const UNIVERSE: Record<Ticker, StockInfo> = {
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

export const DEFAULT_TICKERS: Ticker[] = ["HDFCBANK", "SBIN", "TCS", "MARUTI", "ITC"];
export const INDEX_YAHOO = "^NSEI";
export const INDEX_NAME = "NIFTY 50";
