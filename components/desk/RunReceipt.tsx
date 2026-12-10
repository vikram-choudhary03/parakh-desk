"use client";

import * as Collapsible from "@radix-ui/react-collapsible";
import { ChevronRight } from "lucide-react";
import type { RunResult, SourceHealth } from "@/lib/types";
import { useT } from "./LangContext";

const DOT: Record<SourceHealth, string> = { live: "bg-up", snapshot: "bg-checking", failed: "bg-margin" };

/** For technical judges: what the run cost and where the data came from. */
export function RunReceipt({ result }: { result: RunResult }) {
  const { t } = useT();
  const s = result.stats;
  const items: [string, string][] = [
    [t.receiptItems.calls, `${s.llmCalls}${s.cachedCalls ? ` (+${s.cachedCalls} ${t.receiptItems.cached})` : ""}`],
    [t.receiptItems.tokens, `${((s.inTok + s.outTok) / 1000).toFixed(1)}k`],
    [t.receiptItems.cost, `$${s.costUsd.toFixed(2)}`],
    [t.receiptItems.time, `${(s.ms / 1000).toFixed(1)} s`],
    [t.receiptItems.citations, `${Math.round(result.citationPassRate * 100)}%`],
    [t.receiptItems.brier, `${result.backtest.brier.toFixed(3)} / 0.250`],
  ];
  return (
    <Collapsible.Root className="border-t border-rule py-4">
      <Collapsible.Trigger className="press group flex min-h-[44px] w-full flex-wrap items-center gap-x-3 gap-y-1 text-left">
        <ChevronRight size={16} aria-hidden className="text-pencil transition-transform duration-200 group-data-[state=open]:rotate-90" />
        <span className="text-[14px] font-semibold text-ink-2">{t.receipt}</span>
        <span className="num text-[13px] text-pencil">
          {s.llmCalls} {t.receiptItems.calls} · {(s.ms / 1000).toFixed(1)} s · {Math.round(result.citationPassRate * 100)}% {t.receiptItems.citations}
        </span>
      </Collapsible.Trigger>
      <Collapsible.Content className="fade-in pl-6 pt-3">
        <dl className="num grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          {items.map(([k, v]) => (
            <div key={k}>
              <dt className="text-[12px] text-pencil">{k}</dt>
              <dd className="text-[15px] font-semibold text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-[12px] text-pencil">{t.brierHelp}</p>
        <div className="mt-4">
          <div className="text-[12px] font-semibold text-ink-2">{t.sourcesHealth}</div>
          <ul className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1.5">
            {Object.entries(result.sourcesHealth).map(([name, h]) => (
              <li key={name} className="flex items-center gap-1.5 text-[13px] text-ink">
                <span className={`h-2 w-2 rounded-full ${DOT[h]}`} aria-hidden />
                {name}
                <span className="text-pencil">({t[h]})</span>
              </li>
            ))}
          </ul>
        </div>
      </Collapsible.Content>
    </Collapsible.Root>
  );
}
