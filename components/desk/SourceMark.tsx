"use client";

import * as Popover from "@radix-ui/react-popover";
import { ExternalLink, X } from "lucide-react";
import type { EvidenceItem } from "@/lib/types";
import { formatTime } from "@/lib/i18n";
import { useT } from "./LangContext";

export function shortSource(ev: EvidenceItem): string {
  const s = ev.source;
  if (/yahoo/i.test(s)) return "Yahoo Finance";
  if (ev.origin === "user") return "Your tip";
  if (/^NSE/i.test(s) && /result|announce|filing|corporate/i.test(s)) return "NSE filing";
  if (/^NSE/i.test(s)) return "NSE data";
  if (/RBI/i.test(s)) return "RBI";
  const outlet = s.split(" via ")[0].split(" · ")[0];
  return outlet.length > 22 ? `${outlet.slice(0, 20)}…` : outlet;
}

function Highlighted({ passage, quote }: { passage: string; quote: string }) {
  const i = quote ? passage.toLowerCase().indexOf(quote.toLowerCase()) : -1;
  if (i < 0) return <>{passage}</>;
  return (
    <>
      {passage.slice(0, i)}
      <mark className="rounded-[2px] bg-stamp-wash px-0.5 text-ink [box-decoration-break:clone]">
        {passage.slice(i, i + quote.length)}
      </mark>
      {passage.slice(i + quote.length)}
    </>
  );
}

/** A claim's attestation mark. Opens the exact source passage. */
export function SourceMark({ ev, quote, index }: { ev?: EvidenceItem; quote: string; index: number }) {
  const { t, lang } = useT();
  if (!ev) return null;
  const passage = ev.passages.find((p) => quote && p.toLowerCase().includes(quote.toLowerCase())) ?? ev.passages[0] ?? "";
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="press group ml-1.5 inline-flex min-h-[28px] translate-y-[1px] items-center gap-1 rounded-[3px] border border-stamp/35 px-1.5 align-baseline text-[12px] font-semibold leading-4 text-stamp hover:border-stamp hover:bg-stamp-wash"
        >
          {/* The visible text is the accessible name; the action is added for screen readers only. */}
          <span className="condensed">{shortSource(ev)}</span>
          <sup className="num text-[10px] font-bold">{index}</sup>
          <span className="sr-only">: {t.openSource}</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="pop z-50 w-[min(360px,calc(100vw-24px))] rounded-[var(--r-float)] bg-leaf p-4 text-ink shadow-[var(--shadow-float)]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-cap font-semibold text-stamp">{t.tier[ev.tier]}</div>
              <div className="mt-0.5 text-[15px] font-semibold leading-5">{ev.source}</div>
            </div>
            <Popover.Close className="press -m-1 rounded p-1 text-pencil hover:text-ink" aria-label="Close">
              <X size={16} />
            </Popover.Close>
          </div>
          <blockquote className="mt-3 border-l-2 border-stamp pl-3 text-[14px] leading-[21px] text-ink-2">
            <Highlighted passage={passage} quote={quote} />
          </blockquote>
          <div className="mt-3 flex items-center justify-between gap-3 text-cap text-pencil">
            <span className="num">
              {ev.id} · {t.fetched} {formatTime(ev.fetchedAt, lang)}
              {ev.origin === "snapshot" ? ` · ${t.snapshot}` : ""}
            </span>
            <a
              href={ev.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-stamp hover:underline"
            >
              {t.openSource}
              <ExternalLink size={12} aria-hidden />
            </a>
          </div>
          <Popover.Arrow className="fill-leaf" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
