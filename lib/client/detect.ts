// Finds which stock a pasted tip is about, from company names, short names or tickers.
import type { Ticker } from "@/lib/types";

const ALIASES: Record<Ticker, string[]> = {
  RELIANCE: ["reliance", "ril", "रिलायंस"],
  TCS: ["tcs", "tata consultancy", "टीसीएस"],
  INFY: ["infosys", "infy", "इन्फ़ोसिस", "इंफोसिस"],
  HDFCBANK: ["hdfc bank", "hdfcbank", "hdfc", "एचडीएफ़सी", "एचडीएफसी"],
  ICICIBANK: ["icici bank", "icicibank", "icici", "आईसीआईसीआई"],
  SBIN: ["state bank of india", "state bank", "sbin", "sbi", "एसबीआई", "स्टेट बैंक"],
  ITC: ["itc", "आईटीसी"],
  BHARTIARTL: ["bharti airtel", "bhartiartl", "airtel", "एयरटेल"],
  SUNPHARMA: ["sun pharma", "sunpharma", "sun pharmaceutical", "सन फ़ार्मा", "सन फार्मा"],
  MARUTI: ["maruti suzuki", "maruti", "मारुति"],
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Returns the stock mentioned earliest in the text, or null if none is named. */
export function detectTicker(text: string): Ticker | null {
  let best: { t: Ticker; at: number } | null = null;
  for (const [t, words] of Object.entries(ALIASES) as [Ticker, string[]][]) {
    for (const w of words) {
      const latin = /^[a-z ]+$/.test(w);
      const re = latin ? new RegExp(`(^|[^a-z0-9])${escape(w)}(?![a-z0-9])`, "i") : new RegExp(escape(w));
      const m = re.exec(text);
      if (!m) continue;
      const at = m.index + (latin ? m[1].length : 0);
      if (!best || at < best.at) best = { t, at };
    }
  }
  return best?.t ?? null;
}
