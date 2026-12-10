"use client";

import * as Collapsible from "@radix-ui/react-collapsible";
import { ChevronRight, CircleSlash } from "lucide-react";
import { useState } from "react";
import type { Claim, DeskMemo, EvidenceItem, Forecast, ForecastChange, RunResult } from "@/lib/types";
import { AGENT_BY_ID } from "@/lib/client/agents";
import { AgentAvatar } from "./AgentAvatar";
import { ProbabilityMeter } from "./ProbabilityMeter";
import { SourceMark } from "./SourceMark";
import { Term } from "./Term";
import { useT } from "./LangContext";

function Section({
  title,
  count,
  defaultOpen = false,
  children,
}: {
  title: string;
  count?: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Collapsible.Root open={open} onOpenChange={setOpen} className="border-t border-rule-soft first:border-t-0">
      <Collapsible.Trigger className="press group flex min-h-[44px] w-full items-center gap-2 text-left text-[15px] font-semibold text-ink-2 hover:text-ink">
        <ChevronRight
          size={16}
          aria-hidden
          className="text-pencil transition-transform duration-200 ease-[var(--ease-out)] group-data-[state=open]:rotate-90"
        />
        {title}
        {count !== undefined && <span className="num text-[13px] font-normal text-pencil">({count})</span>}
      </Collapsible.Trigger>
      <Collapsible.Content className="fade-in pb-4 pl-6">{children}</Collapsible.Content>
    </Collapsible.Root>
  );
}

function ClaimList({ claims, evidence, indexOf }: { claims: Claim[]; evidence: Map<string, EvidenceItem>; indexOf: (id: string) => number }) {
  return (
    <ul className="space-y-2">
      {claims.map((c) => (
        <li key={c.id} className="max-w-[68ch] text-[15px] leading-[24px] text-ink">
          {c.text}
          <SourceMark ev={evidence.get(c.evidenceId)} quote={c.quote} index={indexOf(c.evidenceId)} />
        </li>
      ))}
    </ul>
  );
}

function Transcript({ memos }: { memos: DeskMemo[] }) {
  const { lang } = useT();
  if (!memos.length) return null;
  return (
    <ol className="space-y-3">
      {memos.map((m) => {
        const a = AGENT_BY_ID[m.from];
        const stance =
          m.from === "bull" ? "border-up" : m.from === "bear" ? "border-down" : m.from === "judge" ? "border-stamp" : "border-rule";
        return (
          <li key={m.id} className={`fade-in flex gap-3 border-l-2 pl-3 ${stance}`}>
            <AgentAvatar id={m.from} size={24} />
            <div className="min-w-0">
              <div className="text-cap text-pencil">
                <span className="font-semibold text-ink-2">{a.name}</span> · {lang === "hi" ? a.titleHi : a.title}
              </div>
              <p className="text-[14px] leading-[21px] text-ink">{m.text}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Renders text with "[E14]" references as source marks. */
export function Cited({ text, evidence, indexOf }: { text: string; evidence: Map<string, EvidenceItem>; indexOf: (id: string) => number }) {
  const parts = text.split(/(\[E\d+\])/g);
  return (
    <>
      {parts.map((part, i) => {
        const m = part.match(/^\[(E\d+)\]$/);
        if (!m) return <span key={i}>{part.replace(/\s+([.,;:])/g, "$1")}</span>;
        const ev = evidence.get(m[1]);
        return ev ? <SourceMark key={i} ev={ev} quote="" index={indexOf(m[1])} /> : null;
      })}
    </>
  );
}

/**
 * The second layer, for people who want to check the work: the meter with the base rate,
 * every cited reason and risk, claims the checker removed, and the debate itself.
 */
export function HowDecided({
  f,
  result,
  change,
  whatIf,
  memos,
}: {
  f: Forecast;
  result: RunResult;
  change?: ForecastChange;
  whatIf?: { probability: number; because: string };
  memos: DeskMemo[];
}) {
  const { t, lang } = useT();
  const evidence = new Map(result.evidence.map((e) => [e.id, e]));
  const ids = result.evidence.map((e) => e.id);
  const indexOf = (id: string) => ids.indexOf(id) + 1;
  const dropped = result.droppedClaims.filter((c) => c.ticker === f.ticker);
  const sourceCount = new Set([...f.reasons, ...f.risks].map((c) => c.evidenceId)).size;
  const explain = result.explain.perTicker[f.ticker];
  const base = Math.round(f.baseRate * 100);

  return (
    <div className="space-y-4">
      <div className="max-w-[640px]">
        <ProbabilityMeter
          p={f.probability}
          base={f.baseRate}
          adjPts={f.judgeAdjPts}
          from={change && change.kind === "changed" ? change.from : undefined}
          whatIf={whatIf?.probability}
        />
      </div>
      <p className="max-w-[68ch] text-[14px] leading-[21px] text-ink-2">
        <Term id="baseRate">{t.baseRate}</Term>: {t.baseRateHelp(base, f.judgeAdjPts)}{" "}
        <span className="font-semibold text-stamp">{t.sources(sourceCount)}</span>
      </p>
      {whatIf && (
        <p className="max-w-[68ch] rounded-[var(--r-control)] border border-dashed border-ink-2/40 px-3 py-2 text-[14px] leading-[21px] text-ink-2">
          <span className="num font-semibold text-ink">
            {t.whatIf}: {Math.round(whatIf.probability * 100)}%.
          </span>{" "}
          {whatIf.because}
        </p>
      )}
      {explain?.[lang] && (
        <p className="max-w-[68ch] text-[15px] leading-[24px] text-ink-2" lang={lang === "hi" ? "hi" : undefined}>
          {explain[lang]}
        </p>
      )}
      <div>
        <Section title={t.why} count={f.reasons.length} defaultOpen>
          <p className="mb-3 max-w-[68ch] text-[14px] italic leading-[21px] text-pencil">{f.thesis}</p>
          <ClaimList claims={f.reasons} evidence={evidence} indexOf={indexOf} />
          {dropped.length > 0 && (
            <div className="static mt-4 max-w-[68ch] rounded-[var(--r-control)] px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-2">
                <CircleSlash size={14} aria-hidden />
                {t.removedClaims(dropped.length)}
              </div>
              <ul className="mt-1.5 space-y-1">
                {dropped.map((c) => (
                  <li key={c.id} className="text-[13px] leading-[19px] text-pencil">
                    <s className="decoration-pencil/60">{c.text}</s>
                    {c.dropReason && <span className="ml-1.5 not-italic">({t.removedReason[c.dropReason]})</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>
        <Section title={t.whatCouldGoWrong} count={f.risks.length}>
          <ClaimList claims={f.risks} evidence={evidence} indexOf={indexOf} />
        </Section>
        <Section title={t.howDecided} count={memos.length}>
          <Transcript memos={memos} />
        </Section>
      </div>
    </div>
  );
}

export function ForecastSkeleton({ ticker, agentName }: { ticker: string; agentName?: string }) {
  const { t } = useT();
  return (
    <div className="ledger-row py-7" aria-busy="true">
      <div className="flex items-baseline gap-3">
        <span className="text-h4 font-semibold text-ink-2">{ticker}</span>
        <span className="text-[13px] text-pencil">
          {t.researching}
          {agentName ? ` · ${agentName}` : ""}
        </span>
      </div>
      <div className="skeleton mt-4 h-7 w-[min(420px,80%)]" />
      <div className="skeleton mt-4 h-2.5 w-full max-w-[640px]" />
      <div className="skeleton mt-6 h-4 w-[min(300px,60%)]" />
    </div>
  );
}
