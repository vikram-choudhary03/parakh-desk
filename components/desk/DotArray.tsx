"use client";

import { useEffect, useState } from "react";

/**
 * 100 dots for "about N in 100". Filled teal = ends ahead of the market, hollow rust ring =
 * ends behind. Shape and colour both differ, so it reads without colour too.
 * With `from`, the dots start at the old number and walk to the new one once.
 */
export function DotArray({
  value,
  from,
  label,
  compact = false,
}: {
  value: number; // 0..100
  from?: number;
  label: string;
  compact?: boolean;
}) {
  const total = compact ? 10 : 100;
  const scale = (n: number) => (compact ? Math.round(n / 10) : Math.round(n));
  const target = scale(value);
  const start = from !== undefined ? scale(from) : target;
  const [shown, setShown] = useState(start);

  // When the before/after pair changes, jump back to "before" during render, then animate to "after".
  const pair = `${start}:${target}`;
  const [seenPair, setSeenPair] = useState(pair);
  if (seenPair !== pair) {
    setSeenPair(pair);
    setShown(start);
  }

  useEffect(() => {
    if (start === target) return;
    const id = window.setTimeout(() => setShown(target), 650);
    return () => window.clearTimeout(id);
  }, [start, target]);

  const lo = Math.min(start, target);
  return (
    <div
      role="img"
      aria-label={label}
      className={
        compact
          ? "grid w-max grid-cols-[repeat(10,8px)] gap-[3px]"
          : "grid w-full max-w-[400px] grid-cols-[repeat(20,minmax(0,1fr))] gap-[5px] sm:gap-[6px]"
      }
    >
      {Array.from({ length: total }, (_, i) => {
        const ahead = i < shown;
        const moving = i >= lo && i < Math.max(start, target);
        return (
          <span
            key={i}
            aria-hidden
            className={`dot aspect-square rounded-full border-[1.5px] ${compact ? "h-2 w-2" : "w-full"} ${
              ahead ? "border-up bg-up" : "border-down/70 bg-transparent"
            } ${moving && from !== undefined ? "ring-2 ring-stamp/25 ring-offset-0" : ""}`}
            style={{ transitionDelay: moving ? `${(Math.abs(i - lo)) * 45}ms` : "0ms" }}
          />
        );
      })}
    </div>
  );
}
