"use client";

import { motion, useReducedMotion } from "motion/react";
import * as Tooltip from "@radix-ui/react-tooltip";
import { useT } from "./LangContext";

const LO = 0.2;
const HI = 0.8;
const pos = (p: number) => ((Math.min(HI, Math.max(LO, p)) - LO) / (HI - LO)) * 100;
const upScale = (p: number) => Math.max(0, (p - 0.5) / (HI - 0.5));
const downScale = (p: number) => Math.max(0, (0.5 - p) / (0.5 - LO));

/**
 * Forecast meter on a 20–80% scale. The bar grows from the 50% midline toward the
 * forecast: teal above, rust below. A tick marks the history-only base rate.
 */
export function ProbabilityMeter({
  p,
  base,
  from,
  whatIf,
  adjPts,
}: {
  p: number;
  base: number;
  from?: number;
  whatIf?: number;
  adjPts: number;
}) {
  const { t } = useT();
  const reduce = useReducedMotion();
  const start = from ?? p;
  const transition = { duration: reduce ? 0 : 0.4, ease: [0.23, 1, 0.32, 1] as const, delay: from !== undefined && !reduce ? 0.15 : 0 };

  return (
    <Tooltip.Provider delayDuration={200}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <div
            className="relative w-full cursor-help pt-1"
            role="img"
            aria-label={`${Math.round(p * 100)}%. ${t.baseRateHelp(Math.round(base * 100), adjPts)}`}
          >
            {/* track */}
            <div className="relative h-2.5 rounded-[3px] bg-well">
              {/* down half */}
              <div className="absolute inset-y-0 left-0 w-1/2 overflow-hidden">
                <motion.div
                  className="absolute inset-y-0 right-0 w-full origin-right rounded-l-[3px] bg-down"
                  initial={{ scaleX: downScale(start) }}
                  animate={{ scaleX: downScale(p) }}
                  transition={transition}
                />
              </div>
              {/* up half */}
              <div className="absolute inset-y-0 right-0 w-1/2 overflow-hidden">
                <motion.div
                  className="absolute inset-y-0 left-0 w-full origin-left rounded-r-[3px] bg-up"
                  initial={{ scaleX: upScale(start) }}
                  animate={{ scaleX: upScale(p) }}
                  transition={transition}
                />
              </div>
              {/* what-if: dashed outline */}
              {whatIf !== undefined && (
                <div
                  className="absolute -inset-y-[3px] rounded-[3px] border-[1.5px] border-dashed border-ink-2"
                  style={{
                    left: `${Math.min(pos(whatIf), 50)}%`,
                    width: `${Math.abs(pos(whatIf) - 50)}%`,
                  }}
                  aria-hidden
                />
              )}
              {/* 50% midline */}
              <div className="absolute -top-1.5 -bottom-1.5 left-1/2 w-[2px] -translate-x-1/2 rounded-full bg-ink" aria-hidden />
              {/* base-rate tick */}
              <div
                className="absolute top-full mt-[3px] h-0 w-0 -translate-x-1/2 border-x-[5px] border-b-[6px] border-x-transparent border-b-pencil"
                style={{ left: `${pos(base)}%` }}
                aria-hidden
              />
            </div>
            {/* axis */}
            <div className="num relative mt-2.5 h-4 text-cap text-faint" aria-hidden>
              <span className="absolute left-0">20%</span>
              <span className="absolute left-1/2 -translate-x-1/2 text-pencil">50%</span>
              <span className="absolute right-0">80%</span>
              <span
                className="absolute -translate-x-1/2 whitespace-nowrap text-pencil"
                style={{ left: `${Math.min(88, Math.max(12, pos(base)))}%`, top: 14 }}
              >
                {t.baseRate} {Math.round(base * 100)}%
              </span>
            </div>
          </div>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side="top"
            sideOffset={6}
            className="pop z-50 max-w-[280px] rounded-[var(--r-control)] bg-ink px-3 py-2 text-[13px] leading-[19px] text-white shadow-lg"
          >
            {t.baseRateHelp(Math.round(base * 100), adjPts)}
            <Tooltip.Arrow className="fill-ink" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
