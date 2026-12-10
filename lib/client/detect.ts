// Finds which stock a pasted tip is about, from company names, brand names or NSE symbols.
// Works for any NSE-listed company when the full list is passed in.
import type { Ticker } from "@/lib/types";
import { BRANDS, type StockRow } from "./stocks";

const ALIASES: Record<string, string[]> = {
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

/**
 * NSE symbols and one-word company names that are also everyday English words ("STAR", "OIL",
 * "TAKE", "trident"). Tips often shout in capitals, so these are never spotted automatically;
 * the user can still search for them.
 */
const COMMON_WORDS = new Set(
  ("ACCURACY ACE ADVANCE AFFORDABLE ALKALI AMBER ANTHEM APEX ASTRAL AVG AWL AYE BANG BETA BRIGADE BROOKS " +
    "BUTTERFLY CAMPUS CAMS CAPILLARY CELEBRITY CELLO CHALET CLEAN CORONA CRAFTSMAN CREST CROWN CUB CUPID DEEP " +
    "DEN DOLLAR DOLPHIN EDELWEISS ELEVATE EMPOWER ENDURANCE ESCORTS ESTER ETERNAL FACT FLAIR FOCUS FRACTAL " +
    "FUSION GATEWAY GLAND GLOBAL GLOBE GLOTTIS GRANULES GRAPHITE HEXAGON IDEA INCREDIBLE INDIGO INTELLECT IRIS " +
    "JUNIPER KNACK LANCER LANDMARK LOVABLE LUPIN MAGNUM MANKIND MARATHON MARINE MATRIMONY MERCANTILE METROPOLIS " +
    "MONARCH MUFTI NUCLEUS OIL PANACHE PANORAMA PAR PERSISTENT PREMIER PRESTIGE PRIORITY PROTEAN PRUDENT PYRAMID " +
    "RACE RAIN RAINBOW RELIABLE RETAIL RITES ROUTE SAFARI SAIL SAPPHIRE SATIN SHAH SIGMA SIGNATURE SIGNPOST SIS " +
    "SKIPPER SNOWMAN SOUTHWEST SPECTRUM STALLION STAR SUNSHINE SUPREME SYMPHONY TAKE TI TITAN TOTAL TRIDENT " +
    "VERANDA VETO VITAL WEALTH WHEELS WHIRLPOOL YOGI ZODIAC EMS ETHOS NSE BSE RBI SEBI IPO CEO GDP USA EPS")
    .split(" "),
);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const cleanName = (n: string) => n.toLowerCase().replace(/\s*\b(limited|ltd\.?)$/i, "").trim();

/** Earliest whole-word match of `w` in `text` (case-insensitive for Latin, exact for Hindi). */
function findWord(text: string, w: string): number {
  const latin = /^[a-z0-9 &.'-]+$/.test(w);
  const re = latin ? new RegExp(`(^|[^a-z0-9])${escape(w)}(?![a-z0-9])`, "i") : new RegExp(escape(w));
  const m = re.exec(text);
  if (!m) return -1;
  return m.index + (latin ? m[1].length : 0);
}

/**
 * Returns the stock mentioned earliest in the text, or null if none is named.
 * With the full NSE list, also finds any listed company by name or by its symbol in capitals.
 */
export function detectTicker(text: string, rows?: StockRow[] | null): Ticker | null {
  if (!text.trim()) return null;
  let best: { t: Ticker; at: number; len: number } | null = null;
  const consider = (t: Ticker, at: number, len: number) => {
    if (at < 0) return;
    if (!best || at < best.at || (at === best.at && len > best.len)) best = { t, at, len };
  };

  for (const [t, words] of Object.entries(ALIASES)) for (const w of words) consider(t, findWord(text, w), w.length);
  for (const [w, t] of Object.entries(BRANDS)) consider(t, findWord(text, w), w.length);

  if (rows?.length) {
    const lower = text.toLowerCase();
    // Symbols typed in capitals, e.g. "SUZLON" or "BAJAJ-AUTO".
    const symbols = new Set(rows.map((r) => r[0]));
    for (const m of text.matchAll(/(?<![A-Za-z0-9&-])[A-Z][A-Z0-9&-]{2,19}(?![A-Za-z0-9&-])/g)) {
      if (symbols.has(m[0]) && !COMMON_WORDS.has(m[0])) consider(m[0], m.index ?? -1, m[0].length);
    }
    // Longer symbols typed in any case, e.g. "suzlon" or "wipro" (5+ letters, not an everyday word).
    for (const m of text.matchAll(/(?<![A-Za-z0-9&-])[A-Za-z][A-Za-z0-9&-]{4,19}(?![A-Za-z0-9&-])/g)) {
      const up = m[0].toUpperCase();
      if (symbols.has(up) && !COMMON_WORDS.has(up)) consider(up, m.index ?? -1, m[0].length);
    }
    // Full company names, e.g. "Tata Motors" or "Suzlon Energy".
    for (const [sym, name] of rows) {
      const n = cleanName(name);
      if (n.length < 4 || (!n.includes(" ") && COMMON_WORDS.has(n.toUpperCase()))) continue;
      if (!lower.includes(n)) continue; // fast skip before the word-boundary check
      consider(sym, findWord(text, n), n.length);
    }
  }
  return (best as { t: Ticker } | null)?.t ?? null;
}
