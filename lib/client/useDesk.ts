"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DeskMemo, FeedItem, RunResult, Stage, Ticker } from "@/lib/types";
import { DEFAULT_TICKERS, registerStocks } from "@/lib/data/universe";
import type { Lang } from "@/lib/i18n";
import { streamAnalyze } from "./stream";
import { MEMO_SCRIPT, RESULT, withShock } from "./fixtures";

export type Phase = "idle" | "running" | "done" | "error";
export type DemoState = "first" | "running" | "done" | "stock" | "rbi" | "fraud" | "poison" | "whatif";
/** home = tip-first start; stock = one stock's result; practice = compare board + portfolio. */
export type View = "home" | "stock" | "practice";

export interface DeskState {
  lang: Lang;
  sessionId: string;
  tickers: Ticker[];
  feed: FeedItem[];
  phase: Phase;
  stage: Stage | null;
  memos: DeskMemo[];
  result: RunResult | null;
  previous: RunResult | null;
  error: { message: string; retryInSec?: number } | null;
  demo: boolean;
  view: View;
  focus: Ticker | null;
  /** Pretend money the user picked; every rupee figure scales to it on the client. */
  amount: number;
  /** The tip the current result was asked about, if any. */
  tipId: string | null;
}

const SID_KEY = "signaldesk.sessionId";
const feedKey = (sid: string) => `signaldesk.feed.${sid}`;
const resultKey = (sid: string) => `signaldesk.result.${sid}`;
const viewKey = (sid: string) => `signaldesk.view.${sid}`;

function newId(prefix: string) {
  const r = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);
  return `${prefix}-${r}`;
}

type NewTip = Omit<FeedItem, "id" | "sessionId" | "addedAt"> & { id?: string };

const DEMO_VIEW: Record<Exclude<DemoState, "first" | "running">, { view: View; focus: Ticker | null; tipId: string | null }> = {
  done: { view: "practice", focus: null, tipId: null },
  stock: { view: "stock", focus: "SBIN", tipId: null },
  rbi: { view: "practice", focus: null, tipId: "shock-rbi" },
  whatif: { view: "practice", focus: null, tipId: "shock-rbi" },
  fraud: { view: "stock", focus: "HDFCBANK", tipId: "shock-fraud" },
  poison: { view: "stock", focus: "SBIN", tipId: "shock-poison" },
};

export function useDesk(opts: { demo: boolean; demoState?: DemoState; initialLang?: Lang }) {
  const { demo, demoState } = opts;
  const [state, setState] = useState<DeskState>(() => ({
    lang: opts.initialLang ?? "en",
    sessionId: "pending",
    tickers: [...DEFAULT_TICKERS],
    feed: [],
    phase: "idle",
    stage: null,
    memos: [],
    result: null,
    previous: null,
    error: null,
    demo,
    view: "home",
    focus: null,
    amount: 1_000_000,
    tipId: null,
  }));
  const abortRef = useRef<AbortController | null>(null);
  const timersRef = useRef<number[]>([]);

  // Load session id, feed and the last result from this browser. localStorage only exists after
  // mount (the page is server-rendered), so this one-time sync from storage must run in an effect.
  useEffect(() => {
    let sid = "demo";
    if (!demo) {
      sid = localStorage.getItem(SID_KEY) ?? newId("s");
      localStorage.setItem(SID_KEY, sid);
    }
    if (demo && demoState && demoState !== "first") {
      if (demoState === "running") {
        setState((s) => ({ ...s, sessionId: sid, phase: "running", stage: "debate", memos: MEMO_SCRIPT.slice(0, 9), view: "stock", focus: "HDFCBANK" }));
        return;
      }
      const r = demoState === "done" || demoState === "stock" ? RESULT : withShock(demoState);
      setState((s) => ({
        ...s, sessionId: sid, phase: "done", stage: "done", result: r, previous: null,
        memos: MEMO_SCRIPT, feed: r.feed, tickers: r.tickers, ...DEMO_VIEW[demoState],
      }));
      return;
    }
    if (demo) {
      setState((s) => ({ ...s, sessionId: sid }));
      return;
    }
    let feed: FeedItem[] = [];
    let result: RunResult | null = null;
    let saved: { view: View; focus: Ticker | null; tipId: string | null } | null = null;
    try {
      feed = JSON.parse(localStorage.getItem(feedKey(sid)) ?? "[]");
      result = JSON.parse(localStorage.getItem(resultKey(sid)) ?? "null");
      saved = JSON.parse(localStorage.getItem(viewKey(sid)) ?? "null");
    } catch {
      /* ignore corrupt storage */
    }
    registerStocks(result?.stocks);
    const view: View = result ? (saved?.view && saved.view !== "home" ? saved.view : result.tickers.length === 1 ? "stock" : "practice") : "home";
    const focus = view === "stock" ? (saved?.focus && result?.tickers.includes(saved.focus) ? saved.focus : result?.tickers[0] ?? null) : null;
    setState((s) => ({
      ...s, sessionId: sid, feed, result, phase: result ? "done" : "idle", stage: result ? "done" : null,
      tickers: result?.tickers.length ? result.tickers : s.tickers, view, focus, tipId: saved?.tipId ?? null,
    }));
  }, [demo, demoState]);

  // Persist the feed and where the user is.
  useEffect(() => {
    if (demo || state.sessionId === "pending") return;
    localStorage.setItem(feedKey(state.sessionId), JSON.stringify(state.feed));
  }, [demo, state.feed, state.sessionId]);
  useEffect(() => {
    if (demo || state.sessionId === "pending") return;
    localStorage.setItem(viewKey(state.sessionId), JSON.stringify({ view: state.view, focus: state.focus, tipId: state.tipId }));
  }, [demo, state.view, state.focus, state.tipId, state.sessionId]);

  useEffect(() => () => {
    abortRef.current?.abort();
    timersRef.current.forEach((t) => window.clearTimeout(t));
  }, []);

  const setLang = useCallback((lang: Lang) => setState((s) => ({ ...s, lang })), []);
  const setAmount = useCallback((amount: number) => setState((s) => ({ ...s, amount })), []);

  const toggleTicker = useCallback((t: Ticker) => {
    setState((s) => {
      const has = s.tickers.includes(t);
      if (has) return { ...s, tickers: s.tickers.filter((x) => x !== t) };
      if (s.tickers.length >= 5) return s;
      return { ...s, tickers: [...s.tickers, t] };
    });
  }, []);

  const runDemo = useCallback((feed: FeedItem[], tickers: Ticker[]) => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
    setState((s) => ({ ...s, phase: "running", stage: "gather", memos: [], error: null, previous: s.result }));
    const last = feed[feed.length - 1];
    const shock = last?.id === "shock-rbi" ? "rbi" : last?.id === "shock-fraud" ? "fraud" : last?.id === "shock-poison" ? "poison" : null;
    MEMO_SCRIPT.forEach((memo, i) => {
      timersRef.current.push(window.setTimeout(() => {
        setState((s) => ({ ...s, stage: memo.stage, memos: [...s.memos, memo] }));
      }, 220 * (i + 1)));
    });
    timersRef.current.push(window.setTimeout(() => {
      const r = shock ? withShock(shock) : RESULT;
      const focus = tickers.length === 1 ? (r.tickers.includes(tickers[0]) ? tickers[0] : r.tickers[0]) : null;
      setState((s) => ({ ...s, phase: "done", stage: "done", result: r, feed: shock ? r.feed : s.feed, focus: focus ?? s.focus }));
    }, 220 * (MEMO_SCRIPT.length + 2)));
  }, []);

  const runWith = useCallback(async (args: { tickers: Ticker[]; feed: FeedItem[]; refreshData?: boolean; sessionId: string }) => {
    if (demo) {
      runDemo(args.feed, args.tickers);
      return;
    }
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setState((s) => ({ ...s, phase: "running", stage: "gather", memos: [], error: null, previous: s.result }));
    let finished = false; // set by a "result" or "error" event
    try {
      for await (const ev of streamAnalyze(
        { sessionId: args.sessionId, tickers: args.tickers, feed: args.feed, refreshData: args.refreshData },
        ac.signal,
      )) {
        if (ev.type === "memo") setState((s) => ({ ...s, stage: ev.memo.stage, memos: [...s.memos, ev.memo] }));
        else if (ev.type === "stage") setState((s) => ({ ...s, stage: ev.stage }));
        else if (ev.type === "result") {
          finished = true;
          registerStocks(ev.result.stocks);
          try {
            localStorage.setItem(resultKey(args.sessionId), JSON.stringify(ev.result));
          } catch {
            /* storage full: keep going */
          }
          setState((s) => ({ ...s, phase: "done", stage: "done", result: ev.result, feed: ev.result.feed.length ? ev.result.feed : s.feed }));
        } else if (ev.type === "error") {
          finished = true;
          setState((s) => ({ ...s, phase: "error", error: { message: ev.message, retryInSec: ev.retryInSec } }));
        }
      }
      // The server was cut off (e.g. the 300 s limit) before sending a result: never stay on "running".
      if (!finished && !ac.signal.aborted) {
        setState((s) => ({ ...s, phase: "error", error: { message: "The connection closed before the desk finished. Please try again." } }));
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setState((s) => ({ ...s, phase: "error", error: { message: (e as Error).message } }));
    }
  }, [demo, runDemo]);

  /** Re-run with the current stocks and tips (used by retry and "refresh data"). */
  const run = useCallback(async (opt?: { refreshData?: boolean }) => {
    await runWith({ tickers: state.tickers, feed: state.feed, refreshData: opt?.refreshData, sessionId: state.sessionId });
  }, [runWith, state.feed, state.sessionId, state.tickers]);

  /** Tip-first flow: add the tip and research the stock it names (or the default 5). */
  const checkTip = useCallback((tip: NewTip, ticker: Ticker | null) => {
    const item: FeedItem = { ...tip, id: tip.id ?? newId("tip"), sessionId: state.sessionId, addedAt: new Date().toISOString() };
    const feed = [...state.feed.filter((f) => f.id !== item.id), item];
    const tickers = ticker ? [ticker] : [...DEFAULT_TICKERS];
    setState((s) => ({ ...s, feed, tickers, view: ticker ? "stock" : "practice", focus: ticker, tipId: item.id }));
    window.scrollTo({ top: 0 });
    void runWith({ tickers, feed, sessionId: state.sessionId });
  }, [runWith, state.feed, state.sessionId]);

  /** Learn about one stock, with no new tip. */
  const learnStock = useCallback((t: Ticker) => {
    setState((s) => ({ ...s, tickers: [t], view: "stock", focus: t, tipId: null }));
    window.scrollTo({ top: 0 });
    void runWith({ tickers: [t], feed: state.feed, sessionId: state.sessionId });
  }, [runWith, state.feed, state.sessionId]);

  /** Practice mode: compare the picked stocks. */
  const compare = useCallback(() => {
    setState((s) => ({ ...s, view: "practice", focus: null, tipId: null }));
    void runWith({ tickers: state.tickers, feed: state.feed, sessionId: state.sessionId });
  }, [runWith, state.feed, state.sessionId, state.tickers]);

  const goHome = useCallback(() => {
    abortRef.current?.abort();
    timersRef.current.forEach((t) => window.clearTimeout(t));
    setState((s) => ({ ...s, view: "home", focus: null, phase: s.result ? "done" : "idle", error: null }));
    window.scrollTo({ top: 0 });
  }, []);

  const openPractice = useCallback(() => {
    setState((s) => ({ ...s, view: "practice", focus: null }));
    window.scrollTo({ top: 0 });
  }, []);

  const removeTip = useCallback((id: string) => {
    setState((s) => ({ ...s, feed: s.feed.filter((f) => f.id !== id) }));
  }, []);

  return { state, setLang, setAmount, toggleTicker, run, checkTip, learnStock, compare, goHome, openPractice, removeTip };
}
