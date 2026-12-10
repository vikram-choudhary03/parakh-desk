// The desk run: gather → guard → debate → decide → explain, streamed as NDJSON events.
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import type {
  AnalyzeRequest, BeginnerBullet, BeginnerView, Claim, DeskMemo, EvidenceItem, FeedItem, Forecast,
  QuantStats, RunResult, Stage, StreamEvent, Ticker,
} from "@/lib/types";
import { memo } from "@/lib/agents/envelope";
import { getProfile } from "@/lib/agents/profiles.generated";
import { callAgent, DeskBusyError, type CallUsage } from "@/lib/llm";
import { ExplainerOutput, WhatIfOutput, type ClaimOut } from "@/lib/schemas";
import { untrusted } from "@/lib/agents/prompt";
import { numbersSupported, validateClaims } from "@/lib/cite/validator";
import { buildPortfolio, MIN_WINDOWS } from "@/lib/risk/portfolio";
import { runStress } from "@/lib/risk/stress";
import { checkCompliance } from "@/lib/compliance";
import { kvGet, kvSet } from "@/lib/store/redis";
import { appendLedger } from "@/lib/ledger";
import { stockInfo } from "@/lib/data/universe";
import { resolveStocks } from "@/lib/data/listed";
import { frozenGather } from "./snapshot";
import { runIntake } from "./intake";
import { runDebate, type TickerDebate } from "./debate";
import { computeChanges } from "./diff";
import { cacheGet, cacheSet, hashOf } from "./cache";

const pct = (x: number) => `${Math.round(x * 100)}%`;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const round3 = (x: number) => Math.round(x * 1000) / 1000;

export function verbal(p: number): string {
  if (p < 0.35) return "unlikely";
  if (p < 0.45) return "somewhat unlikely";
  if (p <= 0.55) return "a toss-up";
  if (p < 0.65) return "somewhat likely";
  return "likely";
}

export function probabilityFrom(base: number, adjPts: number): number {
  const adj = clamp(Math.round(Number.isFinite(adjPts) ? adjPts : 0), -15, 15);
  return round3(clamp(base + adj / 100, 0.2, 0.8));
}

type ExplainerResult = z.infer<typeof ExplainerOutput>;
type BeginnerOut = ExplainerResult["stocks"][number]["beginner"]["en"];

/** Plain verdict written by code, used when the model's sentence is missing or adds numbers. */
function fallbackVerdict(f: Forecast, lang: "en" | "hi"): string {
  const n = Math.round(f.probability * 100);
  const name = stockInfo(f.ticker).name;
  if (lang === "hi") return `डेस्क के हिसाब से अगले 4 हफ़्तों में ${name} के NIFTY 50 से बेहतर करने की संभावना लगभग 100 में ${n} है।`;
  return `The desk puts the chance that ${name} does better than the NIFTY 50 over the next 4 weeks at about ${n} in 100.`;
}

/**
 * Turn the Explainer's beginner output into a safe BeginnerView: every bullet must point at
 * a validated claim of this stock, inherits that claim's source, and may only use numbers
 * found in the cited passage. Everything passes the compliance filter.
 */
function toBeginner(
  f: Forecast,
  out: BeginnerOut | undefined,
  evidence: EvidenceItem[],
  comply: (s: string) => string,
  lang: "en" | "hi",
): BeginnerView {
  const n = Math.round(f.probability * 100);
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
  const verdict = out?.verdict?.trim() && numbersSupported(out.verdict, undefined, chanceNums)
    ? out.verdict.trim() : fallbackVerdict(f, lang);
  const meansOk = out?.meansForYou?.trim() && numbersSupported(out.meansForYou, undefined, [...chanceNums, "15"]);
  const tip = out?.tipNote?.trim();
  return {
    verdict: comply(verdict),
    why: bullets(out?.why, 3, f.reasons),
    risks: bullets(out?.risks, 2, f.risks),
    meansForYou: meansOk ? comply(out!.meansForYou.trim()) : "",
    ...(tip && numbersSupported(tip, undefined, chanceNums) ? { tipNote: comply(tip) } : {}),
  };
}

function addDays(iso: string, days: number): string {
  return new Date(new Date(iso).getTime() + days * 86_400_000).toISOString();
}

function toClaims(t: Ticker, d: TickerDebate): Claim[] {
  const mk = (agent: Claim["agent"], stance: Claim["stance"], cs: ClaimOut[], tag: string): Claim[] =>
    cs.map((c, i) => ({ id: `${t}-${tag}-${i}`, agent, ticker: t, stance, text: c.text, evidenceId: c.evidenceId.trim().toUpperCase(), quote: c.quote }));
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

/** Turns a stage-by-stage promise pipeline into a live event stream. */
function channel() {
  const queue: StreamEvent[] = [];
  let wake: (() => void) | null = null;
  const push = (e: StreamEvent) => {
    queue.push(e);
    wake?.();
  };
  async function* during<T>(p: Promise<T>): AsyncGenerator<StreamEvent, T> {
    let done = false;
    let val: T | undefined;
    let err: unknown;
    p.then((v) => { val = v; done = true; wake?.(); }, (e) => { err = e; done = true; wake?.(); });
    for (;;) {
      while (queue.length) yield queue.shift()!;
      if (done) break;
      await new Promise<void>((r) => (wake = r));
      wake = null;
    }
    while (queue.length) yield queue.shift()!;
    if (err) throw err;
    return val as T;
  }
  return { push, during };
}

export async function* runDesk(req: AnalyzeRequest): AsyncGenerator<StreamEvent> {
  const started = Date.now();
  const runId = randomUUID();
  const { sessionId } = req;
  const tickers = [...new Set(req.tickers)].slice(0, 5);
  const memos: DeskMemo[] = [];
  const ch = channel();
  const stats = { llmCalls: 0, cachedCalls: 0, inTok: 0, outTok: 0, costUsd: 0 };
  const usage = (u: CallUsage) => {
    stats.llmCalls++;
    stats.inTok += u.inTok;
    stats.outTok += u.outTok;
    stats.costUsd += u.listUsd;
  };
  const emit = (m: DeskMemo) => {
    memos.push(m);
    ch.push({ type: "memo", memo: m });
  };
  // Stage markers go through the same queue as memos, so the stream stays in order.
  const stage = (s: Stage): Promise<void> => {
    ch.push({ type: "stage", stage: s });
    return Promise.resolve();
  };

  try {
    const prev = await kvGet<RunResult>(`run:${sessionId}`);

    // 1. GATHER
    yield* ch.during(stage("gather"));
    // Names and sectors for any NSE company (live NSE list + Yahoo profile); never throws.
    const stocks = yield* ch.during(resolveStocks(tickers));
    emit(memo({ runId, from: "chief", kind: "plan", stage: "gather", text: `New run for ${tickers.join(", ")}${req.feed.length ? ` with ${req.feed.length} tip${req.feed.length > 1 ? "s" : ""} to check` : ""}.` }));
    emit(memo({ runId, from: "scout", kind: "request", stage: "gather", text: "Collecting live data from NSE, Yahoo Finance and news…" }));
    const g = yield* ch.during(frozenGather(sessionId, tickers, Boolean(req.refreshData)));
    const market = g.data;
    const at = new Date(g.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
    emit(memo({
      runId, from: "scout", kind: "result", stage: "gather",
      text: g.reused
        ? `Using the market data collected at ${at} IST for this session, so only new tips can change the result.`
        : `Collected ${market.evidence.length} facts from ${Object.entries(market.sourcesHealth).filter(([, v]) => v !== "failed").map(([k]) => k).join(", ")}.`,
      payload: { sourcesHealth: market.sourcesHealth },
    }));
    const quant: QuantStats[] = market.quant.filter((q) => tickers.includes(q.ticker));
    for (const q of quant) {
      const text =
        q.windows < MIN_WINDOWS
          ? `${q.ticker} is newly listed: only ${q.windows} four-week periods of prices so far, too few to learn from. The desk starts at 50 in 100 (a coin toss) and the paper portfolio will not hold it.`
          : `${q.ticker} beat NIFTY 50 in ${pct(q.baseRate)} of 4-week windows over two years. That is the starting point.`;
      emit(memo({ runId, from: "quant", kind: "result", stage: "gather", ticker: q.ticker, text, payload: q }));
    }

    // 2. GUARD
    yield* ch.during(stage("guard"));
    const intake = yield* ch.during(runIntake(req.feed, { runId, evidence: market.evidence, tickers, emit, usage }));
    const evidence: EvidenceItem[] = [...market.evidence, ...intake.evidence];
    const feed: FeedItem[] = intake.feed;

    // 3. DEBATE
    yield* ch.during(stage("debate"));
    const usable = tickers.filter((t) => quant.some((q) => q.ticker === t));
    for (const t of tickers.filter((x) => !usable.includes(x))) {
      emit(memo({ runId, from: "quant", kind: "result", stage: "debate", ticker: t, text: `${t}: no price history came back from NSE or Yahoo Finance, so the desk left it out of this run.` }));
    }
    if (!usable.length) {
      throw new Error(`no price history came back for ${tickers.join(", ")}. The stock may be newly listed or suspended, or the data sources are down. Try again in a minute or pick another stock.`);
    }
    const debates = yield* ch.during(runDebate(usable, evidence, quant, { runId, emit, usage, cachedCalls: (n) => (stats.cachedCalls += n) }));

    // Citation check (code)
    const all: Claim[] = usable.flatMap((t) => (debates.get(t) ? toClaims(t, debates.get(t)!) : []));
    const v = validateClaims(all, evidence);
    const admitted = new Set(evidence.filter((e) => e.status === "admitted").map((e) => e.id));
    const valid: Claim[] = [];
    const dropped: Claim[] = [...v.dropped];
    for (const c of v.valid) {
      if (admitted.has(c.evidenceId)) valid.push(c);
      else dropped.push({ ...c, valid: false, dropReason: "held_back_evidence" });
    }
    const passRate = all.length ? valid.length / all.length : 1;
    emit(memo({
      runId, from: "compliance", kind: "result", stage: "debate",
      text: `Citation check: ${valid.length} of ${all.length} claims matched their sources word for word (${pct(passRate)}). ${dropped.length} removed.`,
      payload: { passRate, dropped: dropped.length },
    }));

    // Forecasts
    const now = new Date().toISOString();
    const forecasts: Forecast[] = [];
    for (const t of usable) {
      const q = quant.find((x) => x.ticker === t)!;
      const d = debates.get(t);
      const adj = clamp(Math.round(d?.judge.adjustmentPts ?? 0), -15, 15);
      const probability = probabilityFrom(q.baseRate, adj);
      const mine = valid.filter((c) => c.ticker === t && c.agent === "judge");
      const thesis = checkCompliance(d?.judge.thesis ?? "").cleaned;
      forecasts.push({
        ticker: t, horizonDays: 20, benchmark: "NIFTY 50",
        baseRate: round3(q.baseRate), judgeAdjPts: adj, probability, thesis,
        reasons: mine.filter((c) => c.id.includes("-reason-")),
        risks: mine.filter((c) => c.id.includes("-risk-")),
        createdAt: now, resolveOn: addDays(now, 28),
        startPrices: { stock: q.lastClose, index: q.indexLastClose },
      });
      emit(memo({
        runId, from: "judge", kind: "verdict", stage: "debate", ticker: t,
        text: `${t}: moved the base rate ${pct(q.baseRate)} by ${adj >= 0 ? "+" : ""}${adj} points to ${pct(probability)} (${verbal(probability)} to beat NIFTY 50). ${thesis}`,
        payload: { baseRate: q.baseRate, adjustmentPts: adj, probability },
        evidenceIds: mine.map((c) => c.evidenceId),
      }));
    }

    // What-if for held-back economy-wide news: labelled, never changes the official forecast.
    const whatIfItem = feed.find((f) => f.status === "unverified" && !f.serious && (f.scopes ?? []).includes("MACRO"));
    let whatIf: RunResult["whatIf"];
    if (whatIfItem) {
      const key = hashOf({ i: whatIfItem.headline + whatIfItem.body, f: forecasts.map((f) => [f.ticker, f.probability]) });
      let data = await cacheGet<{ stocks: { ticker: string; adjustmentPts: number; because: string }[] }>("whatif", key);
      if (!data) {
        try {
          const r = yield* ch.during(callAgent({
            profile: getProfile("judge"), schema: WhatIfOutput,
            input: `This tip is NOT confirmed. Imagine it were confirmed by an official source. For each stock, how many points (integer, -15 to 15) would you add to your current adjustment, and why in one plain sentence?\n${untrusted("TIP", `${whatIfItem.headline}\n${whatIfItem.scan?.cleanText ?? whatIfItem.body}`)}\nCurrent view:\n${forecasts.map((f) => `${f.ticker} (${stockInfo(f.ticker).sector}): base ${pct(f.baseRate)}, adjustment ${f.judgeAdjPts}, ${f.thesis}`).join("\n")}`,
          }));
          usage(r.usage);
          data = r.data;
          await cacheSet("whatif", key, data);
        } catch { data = null; }
      }
      if (data) {
        whatIf = forecasts.map((f) => {
          const w = data!.stocks.find((s) => s.ticker.toUpperCase() === f.ticker);
          return { ticker: f.ticker, probability: probabilityFrom(f.baseRate, f.judgeAdjPts + (w?.adjustmentPts ?? 0)), because: checkCompliance(w?.because ?? "No clear effect.").cleaned, feedItemId: whatIfItem.id };
        });
        emit(memo({ runId, from: "judge", kind: "result", stage: "debate", text: `What-if only: if “${whatIfItem.headline.slice(0, 60)}” is confirmed later, the desk shows how forecasts would move. The official forecasts stay unchanged.`, payload: whatIf }));
      }
    }

    // 4. DECIDE
    yield* ch.during(stage("decide"));
    const portfolio = buildPortfolio(forecasts, quant, market.series);
    const stress = runStress(portfolio, quant, market.series, feed);
    const invested = portfolio.positions.reduce((s, p) => s + p.rupees, 0);
    const breaches = portfolio.checks.filter((c) => !c.ok || c.action);
    emit(memo({
      runId, from: "risk-officer", kind: "result", stage: "decide",
      text: `Built a ₹10,00,000 paper portfolio: ${portfolio.positions.filter((p) => p.weight > 0).length} stocks, ₹${Math.round(invested).toLocaleString("en-IN")} invested, ${pct(portfolio.cash / portfolio.capital)} cash.${breaches.length ? ` ${breaches.map((b) => b.action ?? b.rule).join("; ")}.` : " All limits met."}`,
      payload: { checks: portfolio.checks },
    }));
    const worst = [...stress].sort((a, b) => a.pnlRupees - b.pnlRupees)[0];
    if (worst) emit(memo({ runId, from: "risk-officer", kind: "result", stage: "decide", text: `Worst stress test: ${worst.label} → ${worst.pnlRupees < 0 ? "−" : ""}₹${Math.abs(Math.round(worst.pnlRupees)).toLocaleString("en-IN")} (${(worst.pnlPct * 100).toFixed(1)}%).` }));

    // 5. EXPLAIN
    yield* ch.during(stage("explain"));
    const changes = yield* ch.during(computeChanges(prev, forecasts, feed, evidence, usage));
    const tipsFor = (t: Ticker) =>
      feed
        .filter((it) => (it.scopes ?? []).some((s) => s === t || s === "MACRO"))
        .map((it) => ({ headline: it.headline, status: it.status, why: it.statusReason ?? "" }));
    const facts = {
      stocks: forecasts.map((f) => ({
        ticker: f.ticker, name: stockInfo(f.ticker).name,
        probability: `${pct(f.probability)} (${verbal(f.probability)}; about ${Math.round(f.probability * 100)} out of 100)`,
        chanceOutOf100: Math.round(f.probability * 100),
        thesis: f.thesis,
        reasons: f.reasons.map((r) => ({ claimId: r.id, text: r.text })),
        risks: f.risks.map((r) => ({ claimId: r.id, text: r.text })),
        tips: tipsFor(f.ticker),
      })),
      portfolio: { cashPct: pct(portfolio.cash / portfolio.capital), positions: portfolio.positions.map((p) => `${p.ticker} ${pct(p.weight)}`) },
      worstStress: worst ? `${worst.label}: ${(worst.pnlPct * 100).toFixed(1)}%` : null,
      changes: (changes ?? []).filter((c) => c.kind !== "unchanged").map((c) => `${c.ticker}: ${c.because}`),
    };
    const exKey = hashOf({ facts, v: getProfile("explainer").version });
    let ex = await cacheGet<ExplainerResult>("explain", exKey);
    if (!ex) {
      try {
        const r = yield* ch.during(callAgent({ profile: getProfile("explainer"), schema: ExplainerOutput, input: `Facts from the desk (trusted, use only these):\n${JSON.stringify(facts, null, 1)}` }));
        usage(r.usage);
        ex = r.data;
        await cacheSet("explain", exKey, ex);
      } catch (e) {
        if (e instanceof DeskBusyError) throw e;
        ex = { overall: { en: forecasts.map((f) => `${f.ticker}: ${f.thesis}`).join(" "), hi: "" }, stocks: [] };
      }
    }
    let complianceFixes = 0;
    const comply = (s: string) => {
      const c = checkCompliance(s);
      if (!c.ok) complianceFixes++;
      return c.cleaned;
    };
    const explain: RunResult["explain"] = {
      overall: { en: comply(ex.overall.en), hi: comply(ex.overall.hi) },
      perTicker: Object.fromEntries(
        forecasts.map((f) => {
          const s = ex!.stocks.find((x) => x.ticker.toUpperCase() === f.ticker);
          return [f.ticker, { en: comply(s?.en ?? f.thesis), hi: comply(s?.hi ?? "") }];
        }),
      ),
      beginner: Object.fromEntries(
        forecasts.map((f) => {
          const s = ex!.stocks.find((x) => x.ticker.toUpperCase() === f.ticker);
          return [f.ticker, {
            en: toBeginner(f, s?.beginner?.en, evidence, comply, "en"),
            hi: toBeginner(f, s?.beginner?.hi, evidence, comply, "hi"),
          }];
        }),
      ),
    };
    const safeChanges = changes?.map((c) => ({ ...c, because: comply(c.because) }));
    emit(memo({ runId, from: "explainer", kind: "result", stage: "explain", text: "Plain-language summary ready in English and Hindi." }));
    emit(memo({ runId, from: "compliance", kind: "result", stage: "explain", text: complianceFixes ? `Rewrote ${complianceFixes} sentence${complianceFixes > 1 ? "s" : ""} that sounded like advice or a promise.` : "Checked every explanation: no advice-like or promise language found." }));
    for (const c of safeChanges ?? []) {
      if (c.kind === "unchanged") continue;
      emit(memo({ runId, from: "chief", kind: "diff", stage: "explain", ticker: c.ticker, text: c.kind === "changed" ? `${c.ticker} ${pct(c.from)} → ${pct(c.to)}: ${c.because}` : `${c.ticker} unchanged at ${pct(c.to)}: ${c.because}`, payload: c, evidenceIds: c.evidenceIds }));
    }

    const result: RunResult = {
      runId, sessionId, at: now, tickers: usable,
      evidence, feed, quant, forecasts,
      droppedClaims: dropped,
      citationPassRate: round3(passRate),
      portfolio, stress, explain,
      changes: safeChanges, whatIf,
      backtest: market.backtest,
      stats: { ...stats, costUsd: Math.round(stats.costUsd * 10000) / 10000, ms: Date.now() - started },
      sourcesHealth: market.sourcesHealth,
      memos,
      stocks: stocks.filter((s) => usable.includes(s.ticker)),
    };
    yield* ch.during(Promise.resolve());
    await kvSet(`run:${sessionId}`, result, 60 * 60 * 24 * 7);
    await appendLedger(sessionId, runId, forecasts);
    yield* ch.during(stage("done"));
    yield { type: "result", result };
  } catch (e) {
    yield* ch.during(Promise.resolve());
    if (e instanceof DeskBusyError) yield { type: "error", message: e.message, retryInSec: e.retryInSec };
    else yield { type: "error", message: `The desk could not finish this run: ${(e as Error).message}` };
  }
}
