"use client";

import { ArrowRight } from "lucide-react";
import type { Ticker } from "@/lib/types";
import { TICKERS } from "@/lib/types";
import { stockName } from "@/lib/data/universe";
import { StockSearch } from "./StockSearch";
import { TipBox, type NewTip } from "./TipBox";
import { Term } from "./Term";
import { useT } from "./LangContext";

/** First screen: a beginner arrives with one tip about one stock. */
export function Home({
  busy,
  onCheck,
  onLearn,
  onPractice,
}: {
  busy: boolean;
  onCheck: (tip: NewTip, ticker: Ticker | null) => void;
  onLearn: (t: Ticker) => void;
  onPractice: () => void;
}) {
  const { t, lang } = useT();
  const hi = lang === "hi" ? "hi" : undefined;
  return (
    <div className="grid gap-x-14 gap-y-10 pb-16 pt-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:pt-14">
      <div className="min-w-0">
        <h1 className="wide text-[32px] font-semibold leading-[38px] tracking-[-0.015em] text-ink sm:text-h1 sm:leading-[44px]" lang={hi}>
          {t.b.homeTitle}
        </h1>
        <p className="mt-3 max-w-[58ch] text-[16px] leading-[25px] text-ink-2" lang={hi}>
          {t.b.homeBody}
        </p>
        <div className="mt-6">
          <TipBox busy={busy} onCheck={onCheck} />
        </div>

        <section className="mt-10" aria-labelledby="learn-title">
          <h2 id="learn-title" className="text-[14px] font-semibold text-ink-2" lang={hi}>
            {t.b.orLearn}
          </h2>
          <StockSearch className="mt-3 max-w-[520px]" onPick={onLearn} disabled={busy} showLabel={false} />
          <p className="mt-4 text-[13px] font-semibold text-pencil" lang={hi}>
            {t.b.popular}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {TICKERS.map((tk) => (
              <button
                key={tk}
                type="button"
                disabled={busy}
                onClick={() => onLearn(tk)}
                className="press inline-flex min-h-[44px] items-center rounded-[var(--r-control)] border border-rule bg-paper px-3.5 text-[14px] font-semibold text-ink hover:border-ink-2/50 hover:bg-leaf disabled:opacity-50"
              >
                <span lang={hi}>{stockName(tk, lang)}</span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <aside className="min-w-0 lg:pt-[92px]">
        <h2 className="text-[14px] font-semibold text-ink-2" lang={hi}>
          {t.b.howItWorks}
        </h2>
        <ol className="mt-3 space-y-3">
          {t.b.steps.map((s, i) => (
            <li key={i} className="flex gap-3">
              <span className="num mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px] border-stamp text-[13px] font-semibold text-stamp">
                {i + 1}
              </span>
              <span className="text-[15px] leading-[23px] text-ink" lang={hi}>
                {i === 1 ? (
                  lang === "hi" ? (
                    <>
                      हम उसे <Term id="filing">NSE फ़ाइलिंग</Term> और बड़े समाचारों से मिलाते हैं।
                    </>
                  ) : (
                    <>
                      We check it against <Term id="filing">NSE filings</Term> and major news.
                    </>
                  )
                ) : (
                  s
                )}
              </span>
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={onPractice}
          className="press group mt-7 flex w-full items-center justify-between gap-3 rounded-[var(--r-float)] border border-rule bg-leaf px-4 py-3.5 text-left hover:border-stamp/40"
        >
          <span className="text-[15px] font-semibold leading-[21px] text-ink" lang={hi}>
            {t.b.practiceLink}
          </span>
          <ArrowRight size={18} aria-hidden className="shrink-0 text-stamp transition-transform duration-200 group-hover:translate-x-0.5" />
        </button>
      </aside>
    </div>
  );
}
