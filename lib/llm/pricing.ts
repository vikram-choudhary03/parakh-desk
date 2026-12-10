// List prices in USD per 1M tokens, used only to show what a run *would* cost on paid tiers.
// We run on free tiers, so the actual charge is $0.
const LIST: Record<string, { in: number; out: number }> = {
  "gemini-3.8-flash": { in: 0.75, out: 3.75 },
  "gemini-3.5-flash-lite": { in: 0.3, out: 2.5 },
  "gemini-3.5-flash": { in: 0.5, out: 3.0 },
  "openai/gpt-oss-120b": { in: 0.15, out: 0.6 },
  "openai/gpt-oss-20b": { in: 0.075, out: 0.3 },
};

export function listPriceUsd(model: string, inTok: number, outTok: number): number {
  const p = LIST[model] ?? { in: 0.5, out: 2 };
  return (inTok * p.in + outTok * p.out) / 1_000_000;
}

/** Free tiers: no charge. Kept separate so the UI can show both numbers honestly. */
export function actualCostUsd(): number {
  return 0;
}
