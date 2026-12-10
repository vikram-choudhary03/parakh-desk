"use client";

import { ArrowRight } from "lucide-react";
import type { RunResult, Ticker } from "@/lib/types";
import { UNIVERSE } from "@/lib/data/universe";
import { verbalKey } from "@/lib/i18n";
import { DotArray } from "./DotArray";
import { Stamp } from "./Stamp";
import { useT } from "./LangContext";

/** One compact row per stock, sorted by chance. A row opens that stock's full result. */
export function CompareBoard({ result, onOpen }: { result: RunResult; onOpen: (t: Ticker) => void }) {
  const { t, lang } = useT();
  const hi = lang === "hi" ? "hi" : undefined;
  const rows = [...result.forecasts].sort((a, b) => b.probability - a.probability);
  return (
    <section aria-labelledby="board-title">
      <h2 id="board-title" className="text-h3 font-semibold text-ink" lang={hi}>
        {t.b.boardTitle}
      </h2>
      <p className="mt-1 max-w-[62ch] text-[14px] leading-[21px] text-pencil" lang={hi}>
        {t.b.boardBody}
      </p>

      <div className="mt-4 hidden grid-cols-[minmax(150px,1.1fr)_minmax(150px,1fr)_150px_minmax(180px,1.6fr)_28px] gap-x-5 border-b border-rule pb-2 text-[12px] font-semibold text-pencil md:grid" aria-hidden>
        <span lang={hi}>{t.b.cols.stock}</span>
        <span lang={hi}>{t.b.cols.thinks}</span>
        <span lang={hi}>{t.b.cols.chance}</span>
        <span lang={hi}>{t.b.cols.reason}</span>
        <span />
      </div>
      <ul className="mt-1 md:mt-0">
        {rows.map((f) => {
          const n = Math.round(f.probability * 100);
          const info = UNIVERSE[f.ticker];
          const name = lang === "hi" ? info.nameHi : info.name;
          const bv = result.explain.beginner?.[f.ticker];
          const reason = bv?.[lang]?.why[0]?.text ?? bv?.en?.why[0]?.text ?? f.reasons[0]?.text ?? f.thesis;
          const c = result.changes?.find((x) => x.ticker === f.ticker);
          const moved = c?.kind === "changed" && Math.round(c.from * 100) !== n ? Math.round(c.from * 100) : undefined;
          const held = c?.kind === "unchanged_held_back";
          return (
            <li key={f.ticker} className="border-b border-rule-soft">
              <button
                type="button"
                onClick={() => onOpen(f.ticker)}
                className={`press group grid w-full grid-cols-[1fr_auto] gap-x-4 gap-y-2 py-4 text-left hover:bg-leaf md:grid-cols-[minmax(150px,1.1fr)_minmax(150px,1fr)_150px_minmax(180px,1.6fr)_28px] md:items-center md:gap-x-5 md:px-0 ${moved !== undefined ? "bg-[linear-gradient(90deg,var(--stamp-wash),transparent_60%)]" : ""}`}
                aria-label={`${name}: ${t.b.short[verbalKey(f.probability)]}, ${t.b.chance(n)}. ${t.b.open}`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-[16px] font-semibold text-ink" lang={hi}>
                    {name}
                  </span>
                  <span className="condensed text-[12px] font-semibold tracking-wide text-pencil">
                    {f.ticker} · {info.sector}
                  </span>
                </span>
                <span className="col-start-1 text-[15px] leading-[21px] text-ink-2 md:col-start-auto" lang={hi}>
                  {t.b.short[verbalKey(f.probability)]}
                  {held && (
                    <span className="mt-1 block">
                      <Stamp kind="held" label={t.unchangedHeld} />
                    </span>
                  )}
                </span>
                <span className="col-start-2 row-span-2 row-start-1 flex flex-col items-end gap-1.5 md:col-start-auto md:row-span-1 md:row-start-auto md:items-start">
                  <span className="num text-[20px] font-semibold leading-none text-ink">
                    {moved !== undefined && <span className="mr-1 text-[14px] font-semibold text-pencil line-through decoration-pencil/60">{moved}</span>}
                    <span className={f.probability >= 0.5 ? "text-up" : "text-down"}>{n}</span>
                  </span>
                  <DotArray value={n} from={moved} label={t.b.dotsLabel(n, name)} compact />
                </span>
                <span className="col-span-2 line-clamp-2 text-[14px] leading-[20px] text-pencil md:col-span-1" lang={hi}>
                  {reason}
                </span>
                <ArrowRight size={18} aria-hidden className="hidden text-stamp transition-transform duration-200 group-hover:translate-x-0.5 md:block" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
