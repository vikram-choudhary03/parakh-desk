// Small text formatters shared by the pipeline, agents' prompts and the voice briefing.
// Number helpers (clip, round) live in lib/quant/stats.ts.

/** A fraction as a whole percent: 0.623 -> "62%". */
export function wholePct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

/** A probability as a whole number out of 100: 0.623 -> 62. */
export function outOf100(p: number): number {
  return Math.round(p * 100);
}

/** A fraction as a signed percent with one decimal: 0.012 -> "+1.2%", -0.03 -> "-3.0%". */
export function signedPct(x: number): string {
  return `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;
}

/** Shortens text to n characters, ending with "…" when cut. */
export function shorten(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

/** Plural helper for counts in sentences: plural(2, "tip") -> "2 tips". */
export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
