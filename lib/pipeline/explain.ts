// Explain stage: the Explainer writes plain English and Hindi from the desk's validated facts
// only; code then checks every bullet's numbers against its cited passage, and Compliance
// rewrites anything that sounds like advice or a promise.

import type { z } from "zod";
import type {
  BeginnerBullet, BeginnerView, Claim, EvidenceItem, FeedItem, Forecast, ForecastChange, Portfolio,
  RunResult, StressResult, Ticker,
} from "@/lib/types";
import { callAgent, DeskBusyError, type CallUsage } from "@/lib/llm";
import { getProfile } from "@/lib/agents/profiles.generated";
import { ExplainerOutput } from "@/lib/schemas";
import { numbersSupported } from "@/lib/cite/validator";
import { checkCompliance } from "@/lib/compliance";
import { stockInfo } from "@/lib/data/universe";
import { outOf100, wholePct } from "@/lib/format";
import { verbal } from "./forecast";
import { cacheGet, cacheSet, hashOf } from "./cache";

type ExplainerResult = z.infer<typeof ExplainerOutput>;
type BeginnerOut = ExplainerResult["stocks"][number]["beginner"]["en"];
type Lang = "en" | "hi";

const MAX_WHY = 3;
const MAX_RISKS = 2;

/** Plain verdict written by code, used when the model's sentence is missing or adds numbers. */
function fallbackVerdict(f: Forecast, lang: Lang): string {
  const n = outOf100(f.probability);
  const name = stockInfo(f.ticker).name;
  if (lang === "hi") return `डेस्क के हिसाब से अगले 4 हफ़्तों में ${name} के NIFTY 50 से बेहतर करने की संभावना लगभग 100 में ${n} है।`;
  return `The desk puts the chance that ${name} does better than the NIFTY 50 over the next 4 weeks at about ${n} in 100.`;
}

/**
 * Turns the Explainer's beginner output into a safe BeginnerView: every bullet must point at
 * a validated claim of this stock, inherits that claim's source, and may only use numbers
 * found in the cited passage. Everything passes the compliance filter.
 */
export function toBeginner(
  f: Forecast,
  out: BeginnerOut | undefined,
  evidence: EvidenceItem[],
  comply: (s: string) => string,
  lang: Lang,
): BeginnerView {
  const n = outOf100(f.probability);
  const chanceNums = [String(n), String(100 - n), "100"];
  const byId = new Map(evidence.map((e) => [e.id, e]));
  const claims = new Map([...f.reasons, ...f.risks].map((c) => [c.id, c]));

  const bullets = (list: BeginnerOut["why"] | undefined, max: number, pool: Claim[]): BeginnerBullet[] => {
    const res: BeginnerBullet[] = [];
    const used = new Set<string>();
    for (const b of list ?? []) {
      const c = claims.get(b.claimId);
      if (!c || used.has(c.id) || !pool.includes(c)) continue;
      if (!b.text.trim() || !numbersSupported(b.text, byId.get(c.evidenceId))) continue;
      used.add(c.id);
      res.push({ text: comply(b.text.trim()), claimId: c.id, evidenceId: c.evidenceId });
      if (res.length >= max) break;
    }
    // English fallback: use the validated claim text itself so a stock never shows no reasons.
    if (!res.length && lang === "en") {
      for (const c of pool.slice(0, max)) res.push({ text: comply(c.text), claimId: c.id, evidenceId: c.evidenceId });
    }
    return res;
  };

  const verdict = out?.verdict?.trim();
  const means = out?.meansForYou?.trim();
  const tip = out?.tipNote?.trim();
  return {
    verdict: comply(verdict && numbersSupported(verdict, undefined, chanceNums) ? verdict : fallbackVerdict(f, lang)),
    why: bullets(out?.why, MAX_WHY, f.reasons),
    risks: bullets(out?.risks, MAX_RISKS, f.risks),
    // "15" is allowed: the explainer may mention the 15% single-stock limit.
    meansForYou: means && numbersSupported(means, undefined, [...chanceNums, "15"]) ? comply(means) : "",
    ...(tip && numbersSupported(tip, undefined, chanceNums) ? { tipNote: comply(tip) } : {}),
  };
}

/** The only facts the Explainer may use: validated claims, the forecast, portfolio and changes. */
function explainerFacts(
  forecasts: Forecast[],
  feed: FeedItem[],
  portfolio: Portfolio,
  worst: StressResult | undefined,
  changes: ForecastChange[] | undefined,
) {
  const tipsFor = (t: Ticker) =>
    feed
      .filter((it) => (it.scopes ?? []).some((s) => s === t || s === "MACRO"))
      .map((it) => ({ headline: it.headline, status: it.status, why: it.statusReason ?? "" }));
  return {
    stocks: forecasts.map((f) => ({
      ticker: f.ticker,
      name: stockInfo(f.ticker).name,
      probability: `${wholePct(f.probability)} (${verbal(f.probability)}; about ${outOf100(f.probability)} out of 100)`,
      chanceOutOf100: outOf100(f.probability),
      thesis: f.thesis,
      reasons: f.reasons.map((r) => ({ claimId: r.id, text: r.text })),
      risks: f.risks.map((r) => ({ claimId: r.id, text: r.text })),
      tips: tipsFor(f.ticker),
    })),
    portfolio: {
      cashPct: wholePct(portfolio.cash / portfolio.capital),
      positions: portfolio.positions.map((p) => `${p.ticker} ${wholePct(p.weight)}`),
    },
    worstStress: worst ? `${worst.label}: ${(worst.pnlPct * 100).toFixed(1)}%` : null,
    changes: (changes ?? []).filter((c) => c.kind !== "unchanged").map((c) => `${c.ticker}: ${c.because}`),
  };
}

/** Calls the Explainer once (cached by facts + profile version). Falls back to the theses if it fails. */
async function callExplainer(facts: ReturnType<typeof explainerFacts>, forecasts: Forecast[], usage: (u: CallUsage) => void): Promise<ExplainerResult> {
  const key = hashOf({ facts, v: getProfile("explainer").version });
  const hit = await cacheGet<ExplainerResult>("explain", key);
  if (hit) return hit;
  try {
    const r = await callAgent({
      profile: getProfile("explainer"),
      schema: ExplainerOutput,
      input: `Facts from the desk (trusted, use only these):\n${JSON.stringify(facts, null, 1)}`,
    });
    usage(r.usage);
    await cacheSet("explain", key, r.data);
    return r.data;
  } catch (e) {
    if (e instanceof DeskBusyError) throw e;
    console.warn(`[explain] using plain theses: ${(e as Error).message}`);
    return { overall: { en: forecasts.map((f) => `${f.ticker}: ${f.thesis}`).join(" "), hi: "" }, stocks: [] };
  }
}

export interface ExplainResult {
  explain: RunResult["explain"];
  /** Changes with their "because" text passed through compliance. */
  changes: ForecastChange[] | undefined;
  /** How many sentences compliance had to rewrite. */
  complianceFixes: number;
}

/** Runs the Explainer and turns its output into safe, cited, compliance-checked text. */
export async function explainRun(args: {
  forecasts: Forecast[];
  feed: FeedItem[];
  evidence: EvidenceItem[];
  portfolio: Portfolio;
  worst: StressResult | undefined;
  changes: ForecastChange[] | undefined;
  usage: (u: CallUsage) => void;
}): Promise<ExplainResult> {
  const { forecasts, feed, evidence, portfolio, worst, changes, usage } = args;
  const ex = await callExplainer(explainerFacts(forecasts, feed, portfolio, worst, changes), forecasts, usage);

  let complianceFixes = 0;
  const comply = (s: string) => {
    const c = checkCompliance(s);
    if (!c.ok) complianceFixes++;
    return c.cleaned;
  };
  const forStock = (t: Ticker) => ex.stocks.find((x) => x.ticker.toUpperCase() === t);

  const explain: RunResult["explain"] = {
    overall: { en: comply(ex.overall.en), hi: comply(ex.overall.hi) },
    perTicker: Object.fromEntries(
      forecasts.map((f) => {
        const s = forStock(f.ticker);
        return [f.ticker, { en: comply(s?.en ?? f.thesis), hi: comply(s?.hi ?? "") }];
      }),
    ),
    beginner: Object.fromEntries(
      forecasts.map((f) => {
        const s = forStock(f.ticker);
        return [
          f.ticker,
          {
            en: toBeginner(f, s?.beginner?.en, evidence, comply, "en"),
            hi: toBeginner(f, s?.beginner?.hi, evidence, comply, "hi"),
          },
        ];
      }),
    ),
  };
  const safeChanges = changes?.map((c) => ({ ...c, because: comply(c.because) }));
  return { explain, changes: safeChanges, complianceFixes };
}
