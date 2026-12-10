// Coordinated-hype detector: near-identical posts arriving close together, or
// pump language ("multibagger", "sure shot", "10x").

import type { FeedItem, HypeResult } from "@/lib/types";

const LEXICON: { re: RegExp; word: string }[] = [
  { re: /\bguarantee(d|s)?\b/i, word: "guaranteed" },
  { re: /\bmulti-?bagger\b/i, word: "multibagger" },
  { re: /\bsure[- ]?shot\b/i, word: "sure shot" },
  { re: /\b\d{1,3}\s?x\b(?! ?\d)/i, word: "10x-style promise" },
  { re: /\brocket(ing)?\b|🚀/i, word: "rocket" },
  { re: /\bto the moon\b|🌕/i, word: "to the moon" },
  { re: /\bpakka\b/i, word: "pakka" },
  { re: /\bjackpot\b/i, word: "jackpot" },
  { re: /\btarget hit\b/i, word: "target hit" },
  { re: /\b(buy|grab) (now|before|today)\b|\blast chance\b|\bdon'?t miss\b/i, word: "urgency" },
  { re: /\bupper circuit\b/i, word: "upper circuit" },
  { re: /\binsider (tip|news|info)\b|\boperator\b/i, word: "insider tip" },
  { re: /\bforward(ed)? (this|to all)\b|\bshare (this|with all)\b/i, word: "forward this" },
  { re: /गारंटी|पक्का|जल्दी खरीदें/, word: "Hindi hype words" },
];

const WINDOW_MS = 30 * 60 * 1000;

function shingles(text: string, k = 3): Set<string> {
  const words = text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + k <= words.length; i++) out.add(words.slice(i, i + k).join(" "));
  if (!out.size && words.length) out.add(words.join(" "));
  return out;
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

export function detectHype(item: FeedItem, all: FeedItem[]): HypeResult {
  const text = `${item.headline} ${item.body}`;
  const reasons: string[] = [];
  const words = LEXICON.filter((l) => l.re.test(text)).map((l) => l.word);
  if (words.length) reasons.push(`pump language: ${words.join(", ")}`);

  const mine = shingles(text);
  const t0 = Date.parse(item.addedAt) || Date.now();
  const similar = all.filter((o) => {
    if (o.id === item.id) return false;
    const t = Date.parse(o.addedAt) || Date.now();
    if (Math.abs(t - t0) > WINDOW_MS) return false;
    return jaccard(mine, shingles(`${o.headline} ${o.body}`)) >= 0.6;
  });
  const clusterSize = similar.length + 1;
  if (clusterSize >= 3) reasons.push(`${clusterSize} near-identical posts within 30 minutes`);
  return { flagged: reasons.length > 0, reasons, clusterSize };
}
