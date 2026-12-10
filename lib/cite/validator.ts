// Citation validator (code, no LLM). A claim survives only if:
//  1. its evidence ID exists and that evidence is admitted (not held back),
//  2. its quote appears word-for-word (after normalising) in one of that item's passages,
//  3. every number in the claim text also appears in that item's passages.
// Anything else is an unsupported claim and is dropped.

import type { Claim, DropReason, EvidenceItem } from "@/lib/types";

/** Lower-case, unify quotes/dashes/spaces, drop ₹ and "rs", remove commas inside numbers. */
export function normaliseText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[‘’`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/₹\s?|\brs\.?\s?(?=\d)|\binr\s?(?=\d)/g, "")
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/[.,;:!?"'()[\]]+(?=\s|$)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Canonical form of a number: "1,132.50" -> "1132.5", "08" -> "8", "-0.80" -> "-0.8". */
export function canonNumber(raw: string): string | null {
  const n = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  return String(Number(n.toFixed(6)));
}

const NUM_RE = /-?\d[\d,]*(?:\.\d+)?/g;

export function numbersIn(s: string): string[] {
  const out: string[] = [];
  // Ignore citation markers such as [E12] / E12 and ordinal-ish words like "Q3".
  const cleaned = s.replace(/\[?\bE\d+\]?/g, " ").replace(/\bQ[1-4]\b/gi, " ").replace(/\bFY\d{2,4}\b/gi, " ");
  for (const m of cleaned.matchAll(NUM_RE)) {
    const c = canonNumber(m[0]);
    if (c !== null) out.push(c);
  }
  return out;
}

function passageNumbers(item: EvidenceItem): Set<string> {
  const set = new Set<string>();
  for (const p of item.passages) for (const n of numbersIn(p)) {
    set.add(n);
    set.add(n.replace(/^-/, "")); // a claim may state "fell 0.8%" for a passage's "-0.8%"
  }
  return set;
}

/**
 * True when every number in `text` appears in the item's passages or in `extra`
 * (e.g. "51 out of 100" derived from the forecast). Used for plain-language rewrites.
 */
export function numbersSupported(text: string, item: EvidenceItem | undefined, extra: string[] = []): boolean {
  const allowed = item ? passageNumbers(item) : new Set<string>();
  for (const e of extra) {
    const c = canonNumber(e);
    if (c !== null) allowed.add(c);
  }
  return numbersIn(text).every((n) => allowed.has(n) || allowed.has(n.replace(/^-/, "")));
}

/**
 * True when the quote appears word-for-word in one passage. A quote shortened with "..."
 * counts if every piece (each at least 8 characters) appears in that passage, in order.
 */
export function quoteInPassages(quote: string, passages: string[]): boolean {
  const pieces = quote.split(/\.{3,}|…/).map(normaliseText).filter(Boolean);
  if (pieces.length === 0 || pieces.join(" ").length < 4) return false;
  if (pieces.length > 1 && pieces.some((p) => p.length < 8)) return false;
  return passages.some((raw) => {
    const p = normaliseText(raw);
    let from = 0;
    for (const piece of pieces) {
      const at = p.indexOf(piece, from);
      if (at < 0) return false;
      from = at + piece.length;
    }
    return true;
  });
}

function checkOne(claim: Claim, byId: Map<string, EvidenceItem>): DropReason | null {
  const item = byId.get(claim.evidenceId);
  if (!item) return "unknown_id";
  if (item.status !== "admitted") return "held_back_evidence";
  if (!quoteInPassages(claim.quote ?? "", item.passages)) return "quote_not_found";
  const allowed = passageNumbers(item);
  for (const n of numbersIn(claim.text)) {
    if (!allowed.has(n) && !allowed.has(n.replace(/^-/, ""))) return "number_not_found";
  }
  return null;
}

export function validateClaims(
  claims: Claim[],
  evidence: EvidenceItem[],
): { valid: Claim[]; dropped: Claim[]; passRate: number } {
  const byId = new Map(evidence.map((e) => [e.id, e]));
  const valid: Claim[] = [];
  const dropped: Claim[] = [];
  for (const c of claims) {
    const reason = checkOne(c, byId);
    if (reason) dropped.push({ ...c, valid: false, dropReason: reason });
    else valid.push({ ...c, valid: true });
  }
  const total = valid.length + dropped.length;
  return { valid, dropped, passRate: total ? valid.length / total : 1 };
}
