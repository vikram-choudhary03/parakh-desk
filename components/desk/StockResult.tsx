"use client";

import * as Collapsible from "@radix-ui/react-collapsible";
import { ChevronRight } from "lucide-react";
import type { BeginnerBullet, DeskMemo, FeedItem, Forecast, RunResult } from "@/lib/types";
import { stockInfo, stockName } from "@/lib/data/universe";
import { MIN_WINDOWS } from "@/lib/risk/portfolio";
import { verbalKey } from "@/lib/i18n";
import type { TermId } from "@/lib/glossary";
import { DotArray } from "./DotArray";
import { HowDecided } from "./ForecastRow";
import { SourceMark } from "./SourceMark";
import { Stamp } from "./Stamp";
import { TipCard, stampFor } from "./TipCard";
import { Explained, Term, TermExtras } from "./Term";
import { useT } from "./LangContext";

/** "For this stock" lines in term popovers, from this run's real numbers. */
function extrasFor(f: Forecast, r: RunResult, lang: "en" | "hi"): Partial<Record<TermId, string>> {
  const q = r.quant.find((x) => x.ticker === f.ticker);
  const name = stockName(f.ticker, lang);
  const out: Partial<Record<TermId, string>> = {};
  if (q?.beta) {
    const b = q.beta.toFixed(2);
    out.beta = lang === "hi" ? `${name}: बीटा ${b}।` : `${name}: beta ${b}.`;
  }
  if (q?.vol) {
    const v = Math.round(q.vol * 100);
    out.volatility = lang === "hi" ? `${name}: सालाना लगभग ${v}% उतार-चढ़ाव।` : `${name}: about ${v}% a year.`;
  }
  for (const e of r.evidence) {
    if (e.ticker !== f.ticker) continue;
    const m = e.passages.join(" ").match(/P\/E[^0-9]{0,24}(\d+(?:\.\d+)?)/i);
    if (m) {
      out.pe = lang === "hi"
        ? `${name}: ${m[1]}, यानी हर ₹1 सालाना मुनाफ़े के लिए लगभग ₹${m[1]}।`
        : `${name}: ${m[1]}, so investors pay about ₹${m[1]} for every ₹1 of yearly profit.`;
      break;
    }
  }
  const base = Math.round(f.baseRate * 100);
  out.baseRate = lang === "hi" ? `${name}: 100 में ${base}।` : `${name}: ${base} in 100.`;
  return out;
}

function Bullets({ items, result, f, tone }: { items: BeginnerBullet[]; result: RunResult; f: Forecast; tone: "up" | "down" }) {
  const { t } = useT();
  const evidence = new Map(result.evidence.map((e) => [e.id, e]));
  const ids = result.evidence.map((e) => e.id);
  const claims = new Map([...f.reasons, ...f.risks].map((c) => [c.id, c]));
  if (!items.length) return <p className="text-[15px] leading-[23px] text-pencil">{t.b.noReasons}</p>;
  return (
    <ul className="space-y-3">
      {items.map((b) => (
        <li key={b.claimId} className="flex gap-2.5 text-[16px] leading-[25px] text-ink">
          <span aria-hidden className={`mt-[10px] h-1.5 w-1.5 shrink-0 rounded-full ${tone === "up" ? "bg-up" : "bg-down"}`} />
          <span>
            <Explained text={b.text} />
            <SourceMark ev={evidence.get(b.evidenceId)} quote={claims.get(b.claimId)?.quote ?? ""} index={ids.indexOf(b.evidenceId) + 1} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Plain bullets from the server's beginner view; falls back to the cited claims themselves. */
function bulletsFor(result: RunResult, f: Forecast, lang: "en" | "hi", kind: "why" | "risks"): BeginnerBullet[] {
  const bv = result.explain.beginner?.[f.ticker];
  const mine = bv?.[lang]?.[kind];
  if (mine?.length) return mine;
  const en = bv?.en?.[kind];
  if (en?.length) return en;
  const src = kind === "why" ? f.reasons : f.risks;
  return src.slice(0, kind === "why" ? 3 : 2).map((c) => ({ text: c.text, claimId: c.id, evidenceId: c.evidenceId }));
}

function Q({ n, title, children, id }: { n: number; title: React.ReactNode; children: React.ReactNode; id: string }) {
  return (
    <section aria-labelledby={id} className="border-t border-rule pt-6">
      <h2 id={id} className="flex items-baseline gap-2.5 text-[18px] font-semibold leading-[24px] text-ink">
        <span className="num text-[14px] font-semibold text-stamp" aria-hidden>
          {n}
        </span>
        {title}
      </h2>
      <div className="mt-3 pl-0 sm:pl-[22px]">{children}</div>
    </section>
  );
}

/** One stock, answered as a beginner asks: is the tip true, what does the desk think, why, what now. */
export function StockResult({
  f,
  result,
  tip,
  memos,
  inSheet = false,
}: {
  f: Forecast;
  result: RunResult;
  tip?: FeedItem;
  memos: DeskMemo[];
  inSheet?: boolean;
}) {
  const { t, lang } = useT();
  const hi = lang === "hi" ? "hi" : undefined;
  const info = stockInfo(f.ticker);
  const name = stockName(f.ticker, lang);
  const n = Math.round(f.probability * 100);
  const young = (result.quant.find((x) => x.ticker === f.ticker)?.windows ?? MIN_WINDOWS) < MIN_WINDOWS;
  const change = result.changes?.find((c) => c.ticker === f.ticker);
  const moved = change?.kind === "changed" && Math.round(change.from * 100) !== n ? Math.round(change.from * 100) : undefined;
  const whatIf = result.whatIf?.find((w) => w.ticker === f.ticker);
  const bv = result.explain.beginner?.[f.ticker]?.[lang];
  const means = bv?.meansForYou || t.b.meansFallback;
  const vk = verbalKey(f.probability);
  const up = f.probability >= 0.5;
  const tipKind = tip ? stampFor(tip, false) : null;
  const tipLine = tip
    ? tipKind === "attested" ? t.b.tip.admitted
      : tipKind === "removed" ? t.b.tip.removed
      : tipKind === "unverified" ? t.b.tip.unverified
      : tipKind === "checking" ? t.b.tip.checking
      : t.b.tip.quarantined
    : "";
  const tipStampLabel = tipKind
    ? tipKind === "attested" ? t.stamp.attested : tipKind === "removed" ? t.stamp.removed : tipKind === "unverified" ? t.stamp.unverified : tipKind === "checking" ? t.stamp.checking : t.stamp.held
    : "";
  let q = 0;
  const verdict = t.b.verdict[vk];
  const Heading = inSheet ? "h2" : "h1";
  const marketWord = lang === "hi" ? "बाज़ार" : "the market";
  const mi = verdict.indexOf(marketWord);

  return (
    <TermExtras value={extrasFor(f, result, lang)}>
      <article aria-labelledby={`sr-${f.ticker}`} className="space-y-7">
        <header className={inSheet ? "pr-10" : ""}>
          {/* The page's main heading on the one-stock screen; a sub-heading inside the side panel. */}
          <Heading id={`sr-${f.ticker}`} className="wide text-[28px] font-semibold leading-[34px] tracking-[-0.01em] text-ink sm:text-h1 sm:leading-[42px]">
            <span lang={hi}>{name}</span>
          </Heading>
          <p className="mt-1 text-[14px] text-pencil">
            <span className="condensed font-semibold tracking-wide">{f.ticker}</span> ·{" "}
            <Term id="sector">{info.sector}</Term> · <span lang={hi}>{t.b.horizon}</span>
          </p>
        </header>

        {tip && (
          <Q n={++q} id={`q1-${f.ticker}`} title={<span lang={hi}>{t.b.q1}</span>}>
            <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
              {tipKind && <Stamp kind={tipKind} label={tipStampLabel} land />}
              <p className="min-w-[240px] flex-1 text-[17px] font-semibold leading-[25px] text-ink" lang={hi}>
                {tipLine}
              </p>
            </div>
            {bv?.tipNote && (
              <p className="mt-2 max-w-[66ch] text-[15px] leading-[23px] text-ink-2" lang={hi}>
                <span className="font-semibold text-ink">{t.b.forThisStock}: </span>
                {bv.tipNote}
              </p>
            )}
            <ul className="mt-3 max-w-[560px]">
              <TipCard item={tip} changes={result.changes} running={false} hideStamp />
            </ul>
          </Q>
        )}

        <Q n={++q} id={`q2-${f.ticker}`} title={<span lang={hi}>{t.b.q2(name)}</span>}>
          <p className="wide text-[22px] font-semibold leading-[29px] text-ink sm:text-h3" lang={hi}>
            {mi >= 0 ? (
              <>
                {verdict.slice(0, mi)}
                <Term id="beatMarket">{marketWord}</Term>
                {verdict.slice(mi + marketWord.length)}
              </>
            ) : (
              verdict
            )}
          </p>
          <div className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-4">
            <DotArray value={n} from={moved} label={t.b.dotsLabel(n, name)} />
            <div className="min-w-[160px]">
              <p className={`num text-[40px] font-semibold leading-none ${up ? "text-up" : "text-down"}`}>
                {n}
                <span className="ml-1 text-[17px] font-semibold text-pencil">/ 100</span>
              </p>
              <ul className="mt-3 space-y-1 text-[13px] leading-[18px] text-ink-2" lang={hi}>
                <li className="flex items-center gap-2">
                  <span aria-hidden className="h-2.5 w-2.5 rounded-full border-[1.5px] border-up bg-up" />
                  {t.b.ahead(n)}
                </li>
                <li className="flex items-center gap-2">
                  <span aria-hidden className="h-2.5 w-2.5 rounded-full border-[1.5px] border-down/70" />
                  {t.b.behind(100 - n)}
                </li>
              </ul>
            </div>
          </div>
          {moved !== undefined && (
            <p className="num mt-3 inline-flex rounded-[var(--r-control)] bg-stamp-wash px-2.5 py-1 text-[14px] font-semibold text-stamp" lang={hi}>
              {t.b.beforeAfter(moved, n)}
            </p>
          )}
          <p className="mt-3 max-w-[66ch] text-[15px] leading-[23px] text-ink-2" lang={hi}>
            <Explained text={t.b.verdictLine(n, name)} only={["nifty"]} />
          </p>
          {young && (
            <p className="mt-3 max-w-[66ch] rounded-[var(--r-control)] bg-margin-wash px-3 py-2 text-[14px] leading-[21px] text-ink" lang={hi}>
              {t.b.newListing(name)}
            </p>
          )}
        </Q>

        <Q n={++q} id={`q3-${f.ticker}`} title={<span lang={hi}>{t.b.whyTitle} · {t.b.risksTitle}</span>}>
          <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
            <div>
              <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-[0.06em] text-up-text" lang={hi}>
                {t.b.whyTitle}
              </h3>
              <div lang={hi}>
                <Bullets items={bulletsFor(result, f, lang, "why")} result={result} f={f} tone="up" />
              </div>
            </div>
            <div>
              <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-[0.06em] text-down-text" lang={hi}>
                {t.b.risksTitle}
              </h3>
              <div lang={hi}>
                <Bullets items={bulletsFor(result, f, lang, "risks")} result={result} f={f} tone="down" />
              </div>
            </div>
          </div>
        </Q>

        <Q n={++q} id={`q4-${f.ticker}`} title={<span lang={hi}>{t.b.q4}</span>}>
          <p className="max-w-[66ch] text-[16px] leading-[25px] text-ink" lang={hi}>
            <Explained text={means} />
          </p>
        </Q>

        <Collapsible.Root className="rounded-[var(--r-float)] border border-rule bg-paper">
          <Collapsible.Trigger className="press group flex min-h-[56px] w-full items-center gap-3 px-4 text-left">
            <ChevronRight
              size={18}
              aria-hidden
              className="shrink-0 text-stamp transition-transform duration-200 ease-[var(--ease-out)] group-data-[state=open]:rotate-90"
            />
            <span>
              <span className="block text-[15px] font-semibold text-ink" lang={hi}>
                {t.b.seeHow}
              </span>
              <span className="block text-[13px] text-pencil" lang={hi}>
                {t.b.seeHowSub}
              </span>
            </span>
          </Collapsible.Trigger>
          <Collapsible.Content className="fade-in border-t border-rule px-4 pb-5 pt-4" data-layer="how-decided">
            <HowDecided f={f} result={result} change={change} whatIf={whatIf} memos={memos} />
          </Collapsible.Content>
        </Collapsible.Root>
      </article>
    </TermExtras>
  );
}
