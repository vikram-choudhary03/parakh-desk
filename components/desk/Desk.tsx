"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, RefreshCw } from "lucide-react";
import type { FeedItem, Ticker } from "@/lib/types";
import type { Lang } from "@/lib/i18n";
import { stockName } from "@/lib/data/universe";
import { useDesk, type DemoState } from "@/lib/client/useDesk";
import { LangProvider, useT } from "./LangContext";
import { Header } from "./Header";
import { Home } from "./Home";
import { TickerPicker } from "./TickerPicker";
import { DeskProgress } from "./DeskProgress";
import { ForecastSkeleton } from "./ForecastRow";
import { StockResult } from "./StockResult";
import { CompareBoard } from "./CompareBoard";
import { StockSheet } from "./StockSheet";
import { TipCard } from "./TipCard";
import { PortfolioPanel } from "./PortfolioPanel";
import { RunReceipt } from "./RunReceipt";
import { VoiceButton } from "./VoiceButton";

export function Desk({
  demo,
  demoState,
  initialLang,
  initialOpen,
}: {
  demo: boolean;
  demoState?: DemoState;
  initialLang?: Lang;
  initialOpen?: Ticker;
}) {
  const desk = useDesk({ demo, demoState, initialLang });
  return (
    <LangProvider lang={desk.state.lang}>
      <DeskBody desk={desk} initialOpen={initialOpen} />
    </LangProvider>
  );
}

function BackLink({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="press -ml-2 inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--r-control)] px-2 text-[14px] font-semibold text-pencil hover:text-ink"
    >
      <ArrowLeft size={16} aria-hidden />
      {label}
    </button>
  );
}

function DeskBody({ desk, initialOpen }: { desk: ReturnType<typeof useDesk>; initialOpen?: Ticker }) {
  const { t, lang } = useT();
  const hi = lang === "hi" ? "hi" : undefined;
  const { state, setLang, setAmount, toggleTicker, run, checkTip, learnStock, compare, goHome, openPractice } = desk;
  const running = state.phase === "running";
  const r = state.result;
  const busyFor = state.phase === "error" ? state.error?.retryInSec ?? null : null;
  const [retryIn, setRetryIn] = useState<number | null>(busyFor);
  const [open, setOpen] = useState<Ticker | null>(initialOpen ?? null);

  // Restart the countdown whenever a new "desk is busy" error arrives (adjusting state during render).
  const [seenError, setSeenError] = useState(state.error);
  if (seenError !== state.error) {
    setSeenError(state.error);
    setRetryIn(busyFor);
  }

  // Latest `run`, so the countdown below can call it without restarting when it changes.
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  }, [run]);

  // "Desk is busy" countdown: tick once a second, then retry. Restarts only on a new error.
  useEffect(() => {
    if (!busyFor) return;
    let left = busyFor;
    const id = window.setInterval(() => {
      left -= 1;
      if (left > 0) {
        setRetryIn(left);
        return;
      }
      window.clearInterval(id);
      setRetryIn(null);
      void runRef.current();
    }, 1000);
    return () => window.clearInterval(id);
  }, [busyFor, state.error]);

  const tip: FeedItem | undefined = state.tipId
    ? r?.feed.find((f) => f.id === state.tipId) ?? state.feed.find((f) => f.id === state.tipId)
    : undefined;
  const focusF = r && state.focus ? r.forecasts.find((f) => f.ticker === state.focus) ?? null : null;
  const memos = r?.memos.length ? r.memos : state.memos;
  const nameOf = (tk: Ticker) => (stockName(tk, lang));

  const readAloud = focusF
    ? `${t.b.verdictLine(Math.round(focusF.probability * 100), nameOf(focusF.ticker))} ${r?.explain.beginner?.[focusF.ticker]?.[lang]?.meansForYou ?? ""}`
    : r
      ? r.explain.overall[lang]
      : t.b.homeBody;
  const voice = <VoiceButton sessionId={state.sessionId} readAloudText={readAloud} />;

  const errorBox = state.phase === "error" && (
    <div role="alert" className="mt-6 flex items-start gap-3 rounded-[var(--r-control)] border border-margin/30 bg-margin-wash px-4 py-3">
      <AlertCircle size={18} className="mt-0.5 shrink-0 text-margin" aria-hidden />
      <div className="text-[14px] leading-[21px] text-ink">
        {retryIn !== null ? t.busy(retryIn) : t.errorRun}
        {retryIn === null && state.error?.message && !/^HTTP \d+$/.test(state.error.message) && (
          <span className="mt-1 block text-pencil">{state.error.message.replace(/^The desk could not finish this run: /, "")}</span>
        )}
        {retryIn === null && (
          <button type="button" onClick={() => void run()} className="ml-2 font-semibold text-stamp underline-offset-2 hover:underline">
            {t.tryAgain}
          </button>
        )}
      </div>
    </div>
  );

  const progress = running && (
    <section className="pt-6" aria-live="polite">
      <h1 className="wide text-[26px] font-semibold leading-[32px] text-ink sm:text-h2" lang={hi}>
        {t.b.running}
        {state.view === "stock" && state.focus ? `: ${nameOf(state.focus)}` : ""}
      </h1>
      <p className="mt-1 text-[15px] text-pencil" lang={hi}>
        {t.b.runningBody}
      </p>
      <DeskProgress stage={state.stage} memos={state.memos} running />
      <div className="mt-2">
        {state.tickers.map((tk) => (
          <ForecastSkeleton key={tk} ticker={nameOf(tk)} />
        ))}
      </div>
    </section>
  );

  return (
    <div className="min-h-dvh">
      <Header lang={state.lang} onLang={setLang} asOf={r?.at} demo={state.demo} voice={voice} />

      <main className="mx-auto max-w-[1120px] px-4 pb-24 lg:px-8">
        {state.view === "home" && (
          <>
            {errorBox}
            <Home busy={running} onCheck={checkTip} onLearn={learnStock} onPractice={openPractice} />
          </>
        )}

        {state.view === "stock" && (
          <div className="pt-4">
            <BackLink onClick={goHome} label={t.b.back} />
            {progress}
            {errorBox}
            {!running && focusF && r && (
              <div className="mt-3 max-w-[860px]">
                <StockResult f={focusF} result={r} tip={tip} memos={memos.filter((m) => m.ticker === focusF.ticker)} />
                <button
                  type="button"
                  onClick={openPractice}
                  className="press group mt-8 flex w-full items-center justify-between gap-3 rounded-[var(--r-float)] border border-rule bg-leaf px-5 py-4 text-left hover:border-stamp/40"
                >
                  <span>
                    <span className="block text-[16px] font-semibold text-ink" lang={hi}>
                      {t.b.practiceTitle}
                    </span>
                    <span className="block text-[14px] text-pencil" lang={hi}>
                      {t.b.practiceBody}
                    </span>
                  </span>
                  <ArrowRight size={18} aria-hidden className="shrink-0 text-stamp transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
                <RunReceipt result={r} />
              </div>
            )}
          </div>
        )}

        {state.view === "practice" && (
          <div className="pt-4">
            <BackLink onClick={goHome} label={t.b.back} />
            {progress}
            {errorBox}
            {!running && (
              <>
                <section className="mt-3" aria-labelledby="practice-title">
                  <h1 id="practice-title" className="wide text-[28px] font-semibold leading-[34px] tracking-[-0.01em] text-ink sm:text-h1 sm:leading-[42px]" lang={hi}>
                    {t.b.practiceTitle}
                  </h1>
                  <p className="mt-2 max-w-[62ch] text-[15px] leading-[23px] text-ink-2" lang={hi}>
                    {t.b.practiceBody}
                  </p>
                  <div className="mt-4">
                    <TickerPicker selected={state.tickers} onToggle={toggleTicker} disabled={running} />
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <button
                      type="button"
                      disabled={state.tickers.length === 0}
                      onClick={compare}
                      className="press inline-flex h-12 items-center gap-2 rounded-[var(--r-control)] bg-stamp px-5 text-[16px] font-semibold text-white hover:bg-[#3d2489] disabled:cursor-not-allowed disabled:bg-rule disabled:text-pencil"
                    >
                      {t.b.compare(state.tickers.length)}
                    </button>
                    {r && (
                      <button
                        type="button"
                        onClick={() => void run({ refreshData: true })}
                        className="press inline-flex h-10 items-center gap-1.5 rounded-[var(--r-control)] px-2 text-[14px] font-semibold text-pencil hover:text-ink"
                      >
                        <RefreshCw size={14} aria-hidden />
                        {t.refreshData}
                      </button>
                    )}
                  </div>
                </section>

                {tip && r && (
                  <section className="mt-8 max-w-[640px]" aria-labelledby="latest-tip">
                    <h2 id="latest-tip" className="mb-2 text-[14px] font-semibold text-ink-2" lang={hi}>
                      {t.b.latestTip}
                    </h2>
                    <ul>
                      <TipCard item={tip} changes={r.changes} running={false} />
                    </ul>
                  </section>
                )}

                {r && (
                  <>
                    <div className="mt-10">
                      <CompareBoard result={r} onOpen={setOpen} />
                    </div>
                    <div className="mt-6 border-t border-rule">
                      <PortfolioPanel portfolio={r.portfolio} stress={r.stress} amount={state.amount} onAmount={setAmount} />
                    </div>
                    <RunReceipt result={r} />
                    <StockSheet ticker={open} result={r} tip={tip} memos={memos} onClose={() => setOpen(null)} />
                  </>
                )}
              </>
            )}
          </div>
        )}
      </main>

      <div className="fixed bottom-4 right-4 z-40 sm:hidden">
        <VoiceButton sessionId={state.sessionId} readAloudText={readAloud} compact />
      </div>
    </div>
  );
}
