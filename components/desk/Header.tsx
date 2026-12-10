"use client";

import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n";
import { formatTime } from "@/lib/i18n";
import { useT } from "./LangContext";

function nseOpen(now: Date): boolean {
  const ist = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  const d = ist.getDay();
  const mins = ist.getHours() * 60 + ist.getMinutes();
  return d >= 1 && d <= 5 && mins >= 9 * 60 + 15 && mins <= 15 * 60 + 30;
}

/** Wordmark: a stamp outline holding a signal trace. */
export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" aria-hidden className="shrink-0 -rotate-3 text-stamp">
      <rect x="1.5" y="1.5" width="23" height="23" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M5 15.5h3l2-6 3 10 2.5-7 1.5 3H21" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Header({
  lang,
  onLang,
  asOf,
  demo,
  voice,
}: {
  lang: Lang;
  onLang: (l: Lang) => void;
  asOf?: string;
  demo: boolean;
  voice: React.ReactNode;
}) {
  const { t } = useT();
  const [open, setOpen] = useState<boolean | null>(null);
  // Market hours depend on the viewer's clock, so read it after mount, then once a minute.
  useEffect(() => {
    const tick = () => setOpen(nseOpen(new Date()));
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 60_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-rule bg-paper/95 backdrop-blur-[6px]">
      <div className="mx-auto flex max-w-[1360px] items-center gap-4 px-4 py-3 lg:px-8">
        <div className="flex items-center gap-2.5">
          <Mark />
          <span className="wide text-[19px] font-semibold tracking-[-0.01em] text-ink">{t.brand}</span>
          {demo && (
            <span className="rounded-[3px] border border-checking/50 px-1.5 text-[11px] font-semibold text-checking">{t.demoBadge}</span>
          )}
        </div>
        <div className="hidden items-center gap-2 text-[13px] text-pencil md:flex">
          {open !== null && (
            <span className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${open ? "bg-up" : "bg-faint"}`} aria-hidden />
              {open ? t.marketOpen : t.marketClosed}
            </span>
          )}
          {asOf && (
            <span className="num">
              · {t.dataAsOf} {formatTime(asOf, lang)} IST
            </span>
          )}
        </div>
        <div className="ml-auto flex items-center gap-3">
          <ToggleGroup.Root
            type="single"
            value={lang}
            onValueChange={(v) => v && onLang(v as Lang)}
            aria-label={t.langLabel}
            className="inline-flex h-9 rounded-full border border-rule bg-leaf p-0.5"
          >
            {(["en", "hi"] as const).map((l) => (
              <ToggleGroup.Item
                key={l}
                value={l}
                lang={l}
                className="press inline-flex min-w-[44px] items-center justify-center rounded-full px-3 text-[13px] font-semibold leading-none text-pencil data-[state=on]:bg-ink data-[state=on]:text-paper"
              >
                {l === "en" ? "English" : "हिंदी"}
              </ToggleGroup.Item>
            ))}
          </ToggleGroup.Root>
          <div className="hidden sm:block">{voice}</div>
        </div>
      </div>
      <div className="border-t border-rule-soft bg-leaf/70">
        <p className="mx-auto flex max-w-[1360px] items-center gap-2 px-4 py-1.5 text-[12.5px] leading-[18px] text-ink-2 lg:px-8">
          <ShieldCheck size={14} className="shrink-0 text-stamp" aria-hidden />
          <span lang={lang === "hi" ? "hi" : undefined}>{t.disclaimer}</span>
        </p>
      </div>
    </header>
  );
}
