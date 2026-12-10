"use client";

import { useId, useState } from "react";
import { ChevronDown, FileWarning, Landmark, MessageSquareWarning, Search } from "lucide-react";
import type { ClaimedSource, FeedItem, Ticker } from "@/lib/types";
import { TICKERS } from "@/lib/types";
import { UNIVERSE } from "@/lib/data/universe";
import { DEMO_SHOCKS } from "@/lib/client/fixtures";
import { detectTicker } from "@/lib/client/detect";
import { useT } from "./LangContext";

export type NewTip = Omit<FeedItem, "id" | "sessionId" | "addedAt"> & { id?: string };

const SOURCES: ClaimedSource[] = ["social", "anonymous", "major_news", "exchange", "regulator", "pasted_doc"];
const EXAMPLES = [
  { id: "shock-rbi", key: "rbi", Icon: Landmark },
  { id: "shock-fraud", key: "fraud", Icon: MessageSquareWarning },
  { id: "shock-poison", key: "poison", Icon: FileWarning },
] as const;

const field =
  "w-full rounded-[var(--r-control)] border border-rule bg-leaf px-3 text-[15px] text-ink placeholder:text-faint transition-colors duration-150 hover:border-pencil/50 focus:border-stamp focus:outline-none";
const chevron =
  "appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%235c6573%22 stroke-width=%222.5%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:12px] bg-[right_12px_center] bg-no-repeat pr-8";

/** Tip-first input: one big box. The stock is found in the text; the user can change it. */
export function TipBox({ onCheck, busy }: { onCheck: (tip: NewTip, ticker: Ticker | null) => void; busy: boolean }) {
  const { t, lang } = useT();
  const ids = useId();
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [source, setSource] = useState<ClaimedSource>("social");
  const [more, setMore] = useState(false);
  const [picked, setPicked] = useState<Ticker | "none" | null>(null); // null = follow auto-detect
  const detected = detectTicker(text);
  const ticker: Ticker | null = picked === null ? detected : picked === "none" ? null : picked;
  const canSubmit = text.trim().length > 3 && !busy;
  const nameOf = (tk: Ticker) => (lang === "hi" ? UNIVERSE[tk].nameHi : UNIVERSE[tk].name);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    const clean = text.trim();
    const firstLine = clean.split(/\n/)[0].replace(/<[^>]*>/g, "").trim();
    onCheck(
      {
        headline: (firstLine || clean).slice(0, 140),
        body: clean,
        url: url.trim() || undefined,
        claimedSource: source,
      },
      ticker,
    );
  }

  return (
    <div>
      <form onSubmit={submit} className="rounded-[var(--r-float)] bg-leaf p-4 shadow-[var(--shadow-float)] sm:p-5">
        <label htmlFor={`${ids}-tip`} className="sr-only">
          {t.b.tipPlaceholder}
        </label>
        <textarea
          id={`${ids}-tip`}
          className={`${field} min-h-[132px] resize-y border-transparent bg-well py-3 text-[16px] leading-[24px] focus:bg-leaf`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t.b.tipPlaceholder}
          maxLength={20000}
        />

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <label htmlFor={`${ids}-stock`} className="text-[14px] font-semibold text-ink-2">
            {t.b.itsAbout}
          </label>
          <select
            id={`${ids}-stock`}
            className={`${field} ${chevron} h-11 w-auto min-w-[200px] font-semibold`}
            value={picked ?? (detected ?? "none")}
            onChange={(e) => setPicked(e.target.value === "none" ? "none" : (e.target.value as Ticker))}
          >
            <option value="none">{t.b.anyStock}</option>
            {TICKERS.map((tk) => (
              <option key={tk} value={tk}>
                {nameOf(tk)}
              </option>
            ))}
          </select>
          <span className="text-[13px] text-pencil" aria-live="polite">
            {text.trim() && picked === null ? (detected ? t.b.autoDetected : t.b.noStock) : ""}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setMore((v) => !v)}
          aria-expanded={more}
          className="press mt-2 flex min-h-[40px] items-center gap-1 text-[13px] font-semibold text-pencil hover:text-ink"
        >
          <ChevronDown size={14} aria-hidden className={`transition-transform duration-200 ${more ? "rotate-180" : ""}`} />
          {t.b.moreOptions}
        </button>
        {more && (
          <div className="fade-in grid gap-3 pb-1 sm:grid-cols-2">
            <label className="block">
              <span className="text-[13px] font-semibold text-ink-2">{t.tipSource}</span>
              <select className={`${field} ${chevron} mt-1 h-11`} value={source} onChange={(e) => setSource(e.target.value as ClaimedSource)}>
                {SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {t.sourceOptions[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[13px] font-semibold text-ink-2">{t.tipUrl}</span>
              <input className={`${field} mt-1 h-11`} value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" placeholder="https://" />
            </label>
          </div>
        )}

        <button
          type="submit"
          disabled={!canSubmit}
          className="press mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[var(--r-control)] bg-stamp px-5 text-[16px] font-semibold text-white hover:bg-[#3d2489] disabled:cursor-not-allowed disabled:bg-rule disabled:text-pencil sm:w-auto"
        >
          <Search size={17} aria-hidden />
          {t.checkTip}
        </button>
      </form>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-[13px] font-semibold text-ink-2">{t.b.tryExample}:</span>
        {EXAMPLES.map((ex) => {
          const shock = DEMO_SHOCKS.find((s) => s.id === ex.id)!;
          return (
            <button
              key={ex.id}
              type="button"
              disabled={busy}
              onClick={() =>
                onCheck(
                  { id: shock.id, headline: shock.headline, body: shock.body, url: shock.url, claimedSource: shock.claimedSource },
                  detectTicker(`${shock.headline}\n${shock.body}`),
                )
              }
              className="press inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-rule bg-leaf px-3.5 text-[14px] font-medium text-ink hover:border-stamp/50 hover:bg-stamp-wash disabled:opacity-50"
            >
              <ex.Icon size={15} aria-hidden className="text-pencil" />
              {t.b.examples[ex.key]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
