"use client";

import { useId, useRef, useState } from "react";
import { Search } from "lucide-react";
import { rememberPick, searchStocks, useStockList, type StockRow } from "@/lib/client/stocks";
import { useT } from "./LangContext";

/**
 * Search box for any NSE-listed company (ARIA combobox: arrows move, Enter picks, Escape closes).
 * Shows clear states for loading, no match, and many matches.
 */
export function StockSearch({
  onPick,
  disabled,
  label,
  showLabel = true,
  className = "",
}: {
  onPick: (ticker: string) => void;
  disabled?: boolean;
  label?: string;
  showLabel?: boolean;
  className?: string;
}) {
  const { t, lang } = useT();
  const hi = lang === "hi" ? "hi" : undefined;
  const id = useId();
  const rows = useStockList();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const query = q.trim();
  const hits = rows && query ? searchStocks(rows, query, 8) : [];
  const show = open && query.length > 0;
  const listId = `${id}-list`;

  function pick(row: StockRow) {
    rememberPick(row);
    onPick(row[0]);
    setQ("");
    setOpen(false);
    setActive(0);
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (hits.length ? (a + 1) % hits.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (hits.length ? (a - 1 + hits.length) % hits.length : 0));
    } else if (e.key === "Enter") {
      if (show && hits[active]) {
        e.preventDefault();
        pick(hits[active]);
      }
    } else if (e.key === "Escape") {
      if (show) {
        e.preventDefault();
        setOpen(false);
      }
    }
  }

  const status = !show ? "" : !rows ? t.b.searchLoading : hits.length ? t.b.searchCount(hits.length) : t.b.searchNone(query);

  return (
    <div className={`relative ${className}`}>
      <label htmlFor={`${id}-input`} className={showLabel ? "mb-1.5 block text-[14px] font-semibold text-ink-2" : "sr-only"} lang={hi}>
        {label ?? t.b.searchLabel}
      </label>
      <div className="relative">
        <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-pencil" />
        <input
          id={`${id}-input`}
          type="text"
          role="combobox"
          aria-expanded={show}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={show && hits[active] ? `${id}-opt-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          maxLength={60}
          disabled={disabled}
          value={q}
          placeholder={t.b.searchPlaceholder}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => {
            if (blurTimer.current) clearTimeout(blurTimer.current);
            setOpen(true);
          }}
          onBlur={() => {
            blurTimer.current = setTimeout(() => setOpen(false), 120);
          }}
          onKeyDown={onKey}
          className="h-11 w-full rounded-[var(--r-control)] border border-rule bg-leaf pl-9 pr-3 text-[15px] text-ink placeholder:text-faint transition-colors duration-150 hover:border-pencil/50 focus:border-stamp focus:outline-none disabled:opacity-50"
        />
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {status}
      </p>

      {show && (
        <div className="pop absolute left-0 right-0 z-40 mt-1.5 rounded-[var(--r-float)] bg-leaf p-1.5 shadow-[var(--shadow-float)]">
          {!rows ? (
            <p className="px-2.5 py-2.5 text-[14px] text-pencil" lang={hi}>
              {t.b.searchLoading}
            </p>
          ) : hits.length === 0 ? (
            <p className="px-2.5 py-2.5 text-[14px] leading-[21px] text-ink-2" lang={hi}>
              {t.b.searchNone(query)}
            </p>
          ) : null}
          <ul id={listId} role="listbox" aria-label={label ?? t.b.searchLabel} className={hits.length ? "" : "hidden"}>
            {hits.map((row, i) => (
              <li
                key={row[0]}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(row)}
                className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-[6px] px-2.5 ${i === active ? "bg-stamp-wash" : ""}`}
              >
                <span className="min-w-0 truncate text-[15px] font-semibold text-ink">{row[1]}</span>
                <span className="condensed shrink-0 text-[12px] font-semibold text-pencil">{row[0]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
