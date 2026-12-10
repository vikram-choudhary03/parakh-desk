// The desk run: gather → guard → debate → decide → explain, streamed as NDJSON events.
// Each stage is a small async generator: it yields agents' memos live and returns its output.
// The stage logic lives in its own module (snapshot, intake, debate, forecast, whatif, explain).

import { randomUUID } from "node:crypto";
import type {
  AnalyzeRequest, DeskMemo, EvidenceItem, FeedItem, Forecast, QuantStats, RunResult, Stage, StockInfo,
  StreamEvent, Ticker,
} from "@/lib/types";
import { memo } from "@/lib/agents/envelope";
import { DeskBusyError, type CallUsage } from "@/lib/llm";
import { buildPortfolio, MIN_WINDOWS } from "@/lib/risk/portfolio";
import { runStress } from "@/lib/risk/stress";
import { kvGet, kvSet } from "@/lib/store/redis";
import { appendLedger } from "@/lib/ledger";
import { resolveStocks } from "@/lib/data/listed";
import { round } from "@/lib/quant/stats";
import { plural, wholePct as pct } from "@/lib/format";
import { channel, type Channel } from "./channel";
import { frozenGather } from "./snapshot";
import { runIntake } from "./intake";
import { runDebate } from "./debate";
import { buildForecasts, checkCitations, verbal } from "./forecast";
import { runWhatIf, whatIfCandidate } from "./whatif";
import { explainRun } from "./explain";
import { computeChanges } from "./diff";

const MAX_TICKERS = 5;
const RUN_TTL_SEC = 60 * 60 * 24 * 7;
const rupees = (x: number) => `₹${Math.abs(Math.round(x)).toLocaleString("en-IN")}`;

type Gathered = Awaited<ReturnType<typeof frozenGather>>["data"];
type Stats = { llmCalls: number; cachedCalls: number; inTok: number; outTok: number; costUsd: number };

/** Everything a stage needs: ids, the event channel, memo and usage recorders. */
interface RunCtx {
  runId: string;
  req: AnalyzeRequest;
  tickers: Ticker[];
  ch: Channel;
  memos: DeskMemo[];
  stats: Stats;
  /** Records a finished memo (from a stage module) and streams it. */
  record: (m: DeskMemo) => void;
  /** Builds a memo for this run, records it and streams it. */
  emit: (m: Omit<Parameters<typeof memo>[0], "runId">) => void;
  usage: (u: CallUsage) => void;
}

function createCtx(req: AnalyzeRequest): RunCtx {
  const runId = randomUUID();
  const ch = channel();
  const memos: DeskMemo[] = [];
  const stats: Stats = { llmCalls: 0, cachedCalls: 0, inTok: 0, outTok: 0, costUsd: 0 };
  const record = (m: DeskMemo) => {
    memos.push(m);
    ch.push({ type: "memo", memo: m });
  };
  return {
    runId,
    req,
    tickers: [...new Set(req.tickers)].slice(0, MAX_TICKERS),
    ch,
    memos,
    stats,
    record,
    emit: (m) => record(memo({ runId, ...m })),
    usage: (u) => {
      stats.llmCalls++;
      stats.inTok += u.inTok;
      stats.outTok += u.outTok;
      stats.costUsd += u.listUsd;
    },
  };
}

/** Stage markers go through the same queue as memos, so the stream stays in order. */
function enterStage(ctx: RunCtx, s: Stage) {
  ctx.ch.push({ type: "stage", stage: s });
  return ctx.ch.during(Promise.resolve());
}

// 1. GATHER: company names and sectors, then live market data (frozen per session).
async function* gather(ctx: RunCtx): AsyncGenerator<StreamEvent, { stocks: StockInfo[]; market: Gathered; quant: QuantStats[] }> {
  const { req, tickers, emit } = ctx;
  yield* enterStage(ctx, "gather");
  const stocks = yield* ctx.ch.during(resolveStocks(tickers));
  const tips = req.feed.length ? ` with ${plural(req.feed.length, "tip")} to check` : "";
  emit({ from: "chief", kind: "plan", stage: "gather", text: `New run for ${tickers.join(", ")}${tips}.` });
  emit({ from: "scout", kind: "request", stage: "gather", text: "Collecting live data from NSE, Yahoo Finance and news…" });

  const g = yield* ctx.ch.during(frozenGather(req.sessionId, tickers, Boolean(req.refreshData)));
  const market = g.data;
  const at = new Date(g.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
  const liveSources = Object.entries(market.sourcesHealth).filter(([, v]) => v !== "failed").map(([k]) => k);
  emit({
    from: "scout", kind: "result", stage: "gather",
    text: g.reused
      ? `Using the market data collected at ${at} IST for this session, so only new tips can change the result.`
      : `Collected ${market.evidence.length} facts from ${liveSources.join(", ")}.`,
    payload: { sourcesHealth: market.sourcesHealth },
  });

  const quant = market.quant.filter((q) => tickers.includes(q.ticker));
  for (const q of quant) {
    const text =
      q.windows < MIN_WINDOWS
        ? `${q.ticker} is newly listed: only ${q.windows} four-week periods of prices so far, too few to learn from. The desk starts at 50 in 100 (a coin toss) and the paper portfolio will not hold it.`
        : `${q.ticker} beat NIFTY 50 in ${pct(q.baseRate)} of 4-week windows over two years. That is the starting point.`;
    emit({ from: "quant", kind: "result", stage: "gather", ticker: q.ticker, text, payload: q });
  }
  return { stocks, market, quant };
}

// 2. GUARD: scan, label and verify every new tip before any agent may use it.
async function* guard(ctx: RunCtx, market: Gathered): AsyncGenerator<StreamEvent, { evidence: EvidenceItem[]; feed: FeedItem[] }> {
  yield* enterStage(ctx, "guard");
  const intake = yield* ctx.ch.during(
    runIntake(ctx.req.feed, { runId: ctx.runId, evidence: market.evidence, tickers: ctx.tickers, emit: ctx.record, usage: ctx.usage }),
  );
  return { evidence: [...market.evidence, ...intake.evidence], feed: intake.feed };
}

// 3. DEBATE: Bull, Bear, Skeptic and Judge per stock; then the citation check and forecasts (code).
async function* debate(
  ctx: RunCtx,
  quant: QuantStats[],
  evidence: EvidenceItem[],
  feed: FeedItem[],
  now: string,
): AsyncGenerator<StreamEvent, { usable: Ticker[]; forecasts: Forecast[]; citations: ReturnType<typeof checkCitations>; whatIf: RunResult["whatIf"] }> {
  const { tickers, emit } = ctx;
  yield* enterStage(ctx, "debate");
  const usable = tickers.filter((t) => quant.some((q) => q.ticker === t));
  for (const t of tickers.filter((x) => !usable.includes(x))) {
    emit({ from: "quant", kind: "result", stage: "debate", ticker: t, text: `${t}: no price history came back from NSE or Yahoo Finance, so the desk left it out of this run.` });
  }
  if (!usable.length) {
    throw new Error(`no price history came back for ${tickers.join(", ")}. The stock may be newly listed or suspended, or the data sources are down. Try again in a minute or pick another stock.`);
  }

  const debates = yield* ctx.ch.during(
    runDebate(usable, evidence, quant, {
      runId: ctx.runId,
      emit: ctx.record,
      usage: ctx.usage,
      cachedCalls: (n) => (ctx.stats.cachedCalls += n),
    }),
  );

  const citations = checkCitations(usable, debates, evidence);
  const { valid, dropped, total, passRate } = citations;
  emit({
    from: "compliance", kind: "result", stage: "debate",
    text: `Citation check: ${valid.length} of ${total} claims matched their sources word for word (${pct(passRate)}). ${dropped.length} removed.`,
    payload: { passRate, dropped: dropped.length },
  });

  const forecasts = buildForecasts(usable, quant, debates, valid, now);
  for (const f of forecasts) {
    const judgeClaims = [...f.reasons, ...f.risks];
    emit({
      from: "judge", kind: "verdict", stage: "debate", ticker: f.ticker,
      text: `${f.ticker}: moved the base rate ${pct(f.baseRate)} by ${f.judgeAdjPts >= 0 ? "+" : ""}${f.judgeAdjPts} points to ${pct(f.probability)} (${verbal(f.probability)} to beat NIFTY 50). ${f.thesis}`,
      payload: { baseRate: f.baseRate, adjustmentPts: f.judgeAdjPts, probability: f.probability },
      evidenceIds: judgeClaims.map((c) => c.evidenceId),
    });
  }

  const item = whatIfCandidate(feed);
  const whatIf = item ? yield* ctx.ch.during(runWhatIf(item, forecasts, ctx.usage)) : undefined;
  if (item && whatIf) {
    emit({
      from: "judge", kind: "result", stage: "debate",
      text: `What-if only: if “${item.headline.slice(0, 60)}” is confirmed later, the desk shows how forecasts would move. The official forecasts stay unchanged.`,
      payload: whatIf,
    });
  }
  return { usable, forecasts, citations, whatIf };
}

// 4. DECIDE: paper portfolio within limits, then stress tests (all code).
async function* decide(ctx: RunCtx, forecasts: Forecast[], quant: QuantStats[], market: Gathered, feed: FeedItem[]) {
  yield* enterStage(ctx, "decide");
  const portfolio = buildPortfolio(forecasts, quant, market.series);
  const stress = runStress(portfolio, quant, market.series, feed);
  const invested = portfolio.positions.reduce((s, p) => s + p.rupees, 0);
  const held = portfolio.positions.filter((p) => p.weight > 0).length;
  const breaches = portfolio.checks.filter((c) => !c.ok || c.action);
  const limits = breaches.length ? ` ${breaches.map((b) => b.action ?? b.rule).join("; ")}.` : " All limits met.";
  ctx.emit({
    from: "risk-officer", kind: "result", stage: "decide",
    text: `Built a ${rupees(portfolio.capital)} paper portfolio: ${held} stocks, ${rupees(invested)} invested, ${pct(portfolio.cash / portfolio.capital)} cash.${limits}`,
    payload: { checks: portfolio.checks },
  });
  const worst = [...stress].sort((a, b) => a.pnlRupees - b.pnlRupees)[0];
  if (worst) {
    ctx.emit({
      from: "risk-officer", kind: "result", stage: "decide",
      text: `Worst stress test: ${worst.label} → ${worst.pnlRupees < 0 ? "−" : ""}${rupees(worst.pnlRupees)} (${(worst.pnlPct * 100).toFixed(1)}%).`,
    });
  }
  return { portfolio, stress, worst };
}

export async function* runDesk(req: AnalyzeRequest): AsyncGenerator<StreamEvent> {
  const started = Date.now();
  const ctx = createCtx(req);
  const { ch, emit, runId } = ctx;
  try {
    const prev = await kvGet<RunResult>(`run:${req.sessionId}`);
    const now = new Date().toISOString();

    const { stocks, market, quant } = yield* gather(ctx);
    const { evidence, feed } = yield* guard(ctx, market);
    const { usable, forecasts, citations, whatIf } = yield* debate(ctx, quant, evidence, feed, now);
    const { portfolio, stress, worst } = yield* decide(ctx, forecasts, quant, market, feed);

    // 5. EXPLAIN: what changed since the last run, then plain English and Hindi.
    yield* enterStage(ctx, "explain");
    const rawChanges = yield* ch.during(computeChanges(prev, forecasts, feed, evidence, ctx.usage));
    const ex = yield* ch.during(explainRun({ forecasts, feed, evidence, portfolio, worst, changes: rawChanges, usage: ctx.usage }));
    emit({ from: "explainer", kind: "result", stage: "explain", text: "Plain-language summary ready in English and Hindi." });
    emit({
      from: "compliance", kind: "result", stage: "explain",
      text: ex.complianceFixes
        ? `Rewrote ${plural(ex.complianceFixes, "sentence")} that sounded like advice or a promise.`
        : "Checked every explanation: no advice-like or promise language found.",
    });
    for (const c of ex.changes ?? []) {
      if (c.kind === "unchanged") continue;
      emit({
        from: "chief", kind: "diff", stage: "explain", ticker: c.ticker,
        text: c.kind === "changed" ? `${c.ticker} ${pct(c.from)} → ${pct(c.to)}: ${c.because}` : `${c.ticker} unchanged at ${pct(c.to)}: ${c.because}`,
        payload: c, evidenceIds: c.evidenceIds,
      });
    }

    const result: RunResult = {
      runId, sessionId: req.sessionId, at: now, tickers: usable,
      evidence, feed, quant, forecasts,
      droppedClaims: citations.dropped,
      citationPassRate: round(citations.passRate, 3),
      portfolio, stress, explain: ex.explain,
      changes: ex.changes, whatIf,
      backtest: market.backtest,
      stats: { ...ctx.stats, costUsd: round(ctx.stats.costUsd, 4), ms: Date.now() - started },
      sourcesHealth: market.sourcesHealth,
      memos: ctx.memos,
      stocks: stocks.filter((s) => usable.includes(s.ticker)),
    };
    yield* ch.during(Promise.resolve());
    await kvSet(`run:${req.sessionId}`, result, RUN_TTL_SEC);
    await appendLedger(req.sessionId, runId, forecasts);
    yield* enterStage(ctx, "done");
    yield { type: "result", result };
  } catch (e) {
    yield* ch.during(Promise.resolve());
    if (e instanceof DeskBusyError) yield { type: "error", message: e.message, retryInSec: e.retryInSec };
    else yield { type: "error", message: `The desk could not finish this run: ${(e as Error).message}` };
  }
}
