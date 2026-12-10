// From debate to forecast, all in code: turn debate output into claims, drop claims that fail
// the citation check, then set each forecast as base rate + the Judge's capped adjustment.

import type { Claim, EvidenceItem, Forecast, QuantStats, Ticker } from "@/lib/types";
import type { ClaimOut } from "@/lib/schemas";
import { validateClaims } from "@/lib/cite/validator";
import { checkCompliance } from "@/lib/compliance";
import { clip, round } from "@/lib/quant/stats";
import type { TickerDebate } from "./debate";

/** The Judge may move the base rate by at most this many points. */
export const JUDGE_MAX_PTS = 15;
/** A forecast always stays inside this range: the desk never claims near-certainty. */
export const PROB_FLOOR = 0.2;
export const PROB_CEIL = 0.8;
/** Forecast horizon in trading days (about 4 weeks), and calendar days until it is scored. */
export const HORIZON_DAYS = 20;
const RESOLVE_AFTER_DAYS = 28;
const DAY_MS = 86_400_000;

/** Plain words for a probability, used in memos and agent prompts. */
export function verbal(p: number): string {
  if (p < 0.35) return "unlikely";
  if (p < 0.45) return "somewhat unlikely";
  if (p <= 0.55) return "a toss-up";
  if (p < 0.65) return "somewhat likely";
  return "likely";
}

/** The Judge's adjustment as whole points within ±JUDGE_MAX_PTS (0 if missing). */
export function judgePoints(adjPts: number | undefined): number {
  const pts = Number.isFinite(adjPts) ? Math.round(adjPts as number) : 0;
  return clip(pts, -JUDGE_MAX_PTS, JUDGE_MAX_PTS);
}

/** Base rate plus the Judge's points, kept between PROB_FLOOR and PROB_CEIL. */
export function probabilityFrom(base: number, adjPts: number): number {
  return round(clip(base + judgePoints(adjPts) / 100, PROB_FLOOR, PROB_CEIL), 3);
}

/** Every claim from one stock's debate, with stable ids like "SBIN-bull-0". */
export function toClaims(t: Ticker, d: TickerDebate): Claim[] {
  const mk = (agent: Claim["agent"], stance: Claim["stance"], cs: ClaimOut[], tag: string): Claim[] =>
    cs.map((c, i) => ({
      id: `${t}-${tag}-${i}`,
      agent,
      ticker: t,
      stance,
      text: c.text,
      evidenceId: c.evidenceId.trim().toUpperCase(),
      quote: c.quote,
    }));
  const adjStance = d.judge.adjustmentPts >= 0 ? "bull" : "bear";
  return [
    ...mk("bull", "bull", d.bull, "bull"),
    ...mk("bear", "bear", d.bear, "bear"),
    ...mk("skeptic", "neutral", d.skeptic, "skeptic"),
    ...mk("bull", "bull", d.bullRebuttal, "bullR"),
    ...mk("bear", "bear", d.bearRebuttal, "bearR"),
    ...mk("judge", adjStance, d.judge.reasons, "reason"),
    ...mk("judge", "bear", d.judge.risks, "risk"),
  ];
}

export interface CitationResult {
  total: number;
  valid: Claim[];
  dropped: Claim[];
  passRate: number;
}

/**
 * Keeps only claims whose quote and numbers are in the cited passage AND whose evidence was
 * admitted. Claims citing held-back tips are dropped, so an unverified tip cannot move a forecast.
 */
export function checkCitations(tickers: Ticker[], debates: Map<Ticker, TickerDebate>, evidence: EvidenceItem[]): CitationResult {
  const all = tickers.flatMap((t) => {
    const d = debates.get(t);
    return d ? toClaims(t, d) : [];
  });
  const checked = validateClaims(all, evidence);
  const admitted = new Set(evidence.filter((e) => e.status === "admitted").map((e) => e.id));
  const valid: Claim[] = [];
  const dropped: Claim[] = [...checked.dropped];
  for (const c of checked.valid) {
    if (admitted.has(c.evidenceId)) valid.push(c);
    else dropped.push({ ...c, valid: false, dropReason: "held_back_evidence" });
  }
  return { total: all.length, valid, dropped, passRate: all.length ? valid.length / all.length : 1 };
}

/** One forecast per stock: base rate + Judge points, with the Judge's validated reasons and risks. */
export function buildForecasts(
  tickers: Ticker[],
  quant: QuantStats[],
  debates: Map<Ticker, TickerDebate>,
  validClaims: Claim[],
  now: string,
): Forecast[] {
  const forecasts: Forecast[] = [];
  for (const t of tickers) {
    const q = quant.find((x) => x.ticker === t);
    if (!q) continue;
    const judge = debates.get(t)?.judge;
    const adj = judgePoints(judge?.adjustmentPts);
    const mine = validClaims.filter((c) => c.ticker === t && c.agent === "judge");
    forecasts.push({
      ticker: t,
      horizonDays: HORIZON_DAYS,
      benchmark: "NIFTY 50",
      baseRate: round(q.baseRate, 3),
      judgeAdjPts: adj,
      probability: probabilityFrom(q.baseRate, adj),
      thesis: checkCompliance(judge?.thesis ?? "").cleaned,
      reasons: mine.filter((c) => c.id.includes("-reason-")),
      risks: mine.filter((c) => c.id.includes("-risk-")),
      createdAt: now,
      resolveOn: new Date(new Date(now).getTime() + RESOLVE_AFTER_DAYS * DAY_MS).toISOString(),
      startPrices: { stock: q.lastClose, index: q.indexLastClose },
    });
  }
  return forecasts;
}
