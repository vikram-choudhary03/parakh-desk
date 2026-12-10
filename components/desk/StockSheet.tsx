"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { DeskMemo, FeedItem, RunResult, Ticker } from "@/lib/types";
import { UNIVERSE } from "@/lib/data/universe";
import { StockResult } from "./StockResult";
import { useT } from "./LangContext";

/** One stock's full result: a side sheet on desktop, full screen on mobile. */
export function StockSheet({
  ticker,
  result,
  tip,
  memos,
  onClose,
}: {
  ticker: Ticker | null;
  result: RunResult;
  tip?: FeedItem;
  memos: DeskMemo[];
  onClose: () => void;
}) {
  const { t, lang } = useT();
  const f = ticker ? result.forecasts.find((x) => x.ticker === ticker) : undefined;
  return (
    <Dialog.Root open={!!f} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="scrim fixed inset-0 z-50 bg-ink/30" />
        <Dialog.Content
          className="sheet fixed inset-0 z-50 overflow-y-auto bg-paper px-4 pb-16 pt-5 shadow-[var(--shadow-float)] focus:outline-none sm:inset-y-0 sm:left-auto sm:right-0 sm:w-[min(720px,92vw)] sm:px-8"
          aria-describedby={undefined}
        >
          <Dialog.Title className="sr-only">{f ? (lang === "hi" ? UNIVERSE[f.ticker].nameHi : UNIVERSE[f.ticker].name) : ""}</Dialog.Title>
          <Dialog.Close
            className="press absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-full text-pencil hover:bg-well hover:text-ink sm:right-5 sm:top-5"
            aria-label={t.b.close}
          >
            <X size={20} />
          </Dialog.Close>
          {f && (
            <StockResult
              f={f}
              result={result}
              tip={tip && (tip.scopes ?? []).some((s) => s === f.ticker || s === "MACRO") ? tip : undefined}
              memos={memos.filter((m) => m.ticker === f.ticker)}
              inSheet
            />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
