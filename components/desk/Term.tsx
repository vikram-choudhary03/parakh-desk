"use client";

import * as Popover from "@radix-ui/react-popover";
import { createContext, useContext, useRef, useState } from "react";
import { GLOSSARY, findTerms, type TermId } from "@/lib/glossary";
import { useT } from "./LangContext";

/** Optional "for this stock" lines, filled from real evidence by the page. */
const ExtrasCtx = createContext<Partial<Record<TermId, string>>>({});
export const TermExtras = ExtrasCtx.Provider;

/**
 * A market word with a dotted underline. Hover (mouse) or tap/Enter (touch, keyboard)
 * opens a short plain meaning.
 */
export function Term({ id, children }: { id: TermId; children: React.ReactNode }) {
  const { lang } = useT();
  const extras = useContext(ExtrasCtx);
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const e = GLOSSARY[id];
  const extra = extras[id];
  const hoverOpen = (ev: React.PointerEvent) => {
    if (ev.pointerType !== "mouse") return;
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    setOpen(true);
  };
  const hoverClose = (ev: React.PointerEvent) => {
    if (ev.pointerType !== "mouse") return;
    closeTimer.current = window.setTimeout(() => setOpen(false), 120);
  };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          onPointerEnter={hoverOpen}
          onPointerLeave={hoverClose}
          data-term={id}
          className="term relative inline cursor-help rounded-[2px] text-left font-[inherit] text-inherit underline decoration-stamp/60 decoration-dotted decoration-[1.5px] underline-offset-[3px] hover:decoration-stamp hover:decoration-solid"
          aria-label={`${typeof children === "string" ? children : e.title[lang]}: ${lang === "hi" ? "मतलब देखें" : "what does this mean?"}`}
        >
          {children}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          align="center"
          sideOffset={6}
          collisionPadding={12}
          onPointerEnter={hoverOpen}
          onPointerLeave={hoverClose}
          onOpenAutoFocus={(ev) => ev.preventDefault()}
          className="pop z-[60] w-[min(300px,calc(100vw-24px))] rounded-[var(--r-float)] bg-ink px-3.5 py-3 text-paper shadow-[var(--shadow-float)]"
          lang={lang === "hi" ? "hi" : undefined}
        >
          <div className="text-[13px] font-semibold leading-[18px] text-white">{e.title[lang]}</div>
          <p className="mt-1 text-[13.5px] leading-[20px] text-paper/90">{e.meaning[lang]}</p>
          {extra && <p className="mt-2 border-t border-white/15 pt-2 text-[13px] leading-[19px] text-white">{extra}</p>}
          <Popover.Arrow className="fill-ink" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Renders text with the first mention of each glossary word explained. */
export function Explained({ text, only }: { text: string; only?: TermId[] }) {
  const { lang } = useT();
  const hits = findTerms(text, lang, only);
  if (!hits.length) return <>{text}</>;
  const out: React.ReactNode[] = [];
  let at = 0;
  hits.forEach((h, i) => {
    if (h.start > at) out.push(text.slice(at, h.start));
    out.push(
      <Term key={i} id={h.id}>
        {text.slice(h.start, h.end)}
      </Term>,
    );
    at = h.end;
  });
  if (at < text.length) out.push(text.slice(at));
  return <>{out}</>;
}
