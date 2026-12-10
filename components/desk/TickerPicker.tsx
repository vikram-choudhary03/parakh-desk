"use client";

import * as Popover from "@radix-ui/react-popover";
import { Plus, X } from "lucide-react";
import { TICKERS, type Ticker } from "@/lib/types";
import { UNIVERSE } from "@/lib/data/universe";
import { useT } from "./LangContext";

export function TickerPicker({
  selected,
  onToggle,
  disabled,
}: {
  selected: Ticker[];
  onToggle: (t: Ticker) => void;
  disabled: boolean;
}) {
  const { t, lang } = useT();
  const rest = TICKERS.filter((x) => !selected.includes(x));
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t.yourStocks}>
      {selected.map((tk) => (
        <span
          key={tk}
          className="inline-flex h-9 items-center gap-1 rounded-[var(--r-control)] border border-rule bg-leaf pl-3 pr-1 text-[14px] font-semibold text-ink"
        >
          <span className="condensed">{tk}</span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onToggle(tk)}
            className="press inline-flex h-8 w-8 items-center justify-center rounded text-faint hover:text-margin disabled:opacity-40"
            aria-label={`${t.removeStock} ${UNIVERSE[tk].name}`}
          >
            <X size={14} />
          </button>
        </span>
      ))}
      {selected.length < 5 && (
        <Popover.Root>
          <Popover.Trigger
            disabled={disabled}
            className="press inline-flex h-9 items-center gap-1 rounded-[var(--r-control)] border border-dashed border-pencil/50 px-3 text-[14px] font-semibold text-pencil hover:border-stamp hover:text-stamp disabled:opacity-40"
          >
            <Plus size={14} aria-hidden />
            {t.addStock}
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              align="start"
              sideOffset={6}
              className="pop z-50 w-64 rounded-[var(--r-float)] bg-leaf p-1.5 shadow-[var(--shadow-float)]"
            >
              <ul>
                {rest.map((tk) => (
                  <li key={tk}>
                    <Popover.Close asChild>
                      <button
                        type="button"
                        onClick={() => onToggle(tk)}
                        className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-[6px] px-2.5 text-left text-[14px] hover:bg-stamp-wash"
                      >
                        <span className="text-ink" lang={lang === "hi" ? "hi" : undefined}>
                          {lang === "hi" ? UNIVERSE[tk].nameHi : UNIVERSE[tk].name}
                        </span>
                        <span className="condensed text-[12px] font-semibold text-pencil">{tk}</span>
                      </button>
                    </Popover.Close>
                  </li>
                ))}
              </ul>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )}
    </div>
  );
}
