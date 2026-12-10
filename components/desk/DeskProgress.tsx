"use client";

import { Check } from "lucide-react";
import type { DeskMemo, Stage } from "@/lib/types";
import { AGENTS, AGENT_BY_ID, STAGES } from "@/lib/client/agents";
import { AgentAvatar, Waveform } from "./AgentAvatar";
import { useT } from "./LangContext";

/** Gather → Guard → Debate → Decide → Explain. A real sequence, so it is numbered. */
export function DeskProgress({
  stage,
  memos,
  running,
  preview = false,
}: {
  stage: Stage | null;
  memos: DeskMemo[];
  running: boolean;
  /** First visit: explain who does what, no progress state. */
  preview?: boolean;
}) {
  const { t } = useT();
  const activeIdx = stage === "done" ? STAGES.length : stage ? STAGES.indexOf(stage as (typeof STAGES)[number]) : -1;
  const lastFrom = memos.length ? memos[memos.length - 1].from : null;
  const recent = memos.slice(-4);

  return (
    <section aria-label={t.progress} className={preview ? "pt-3" : "py-5"}>
      <ol className={preview ? "grid grid-cols-1 gap-4 sm:grid-cols-5 sm:gap-3" : "grid grid-cols-5 gap-2 sm:gap-3"}>
        {STAGES.map((s, i) => {
          const done = i < activeIdx;
          const active = i === activeIdx && running;
          const agents = AGENTS.filter((a) => a.stage === s && a.id !== "voice-host");
          return (
            <li key={s} className="min-w-0">
              <div
                className={`h-[3px] rounded-full transition-colors duration-300 ${done ? "bg-ink" : active ? "bg-stamp" : "bg-rule"}`}
                aria-hidden
              />
              <div className="mt-2 flex items-center gap-1.5">
                <span
                  className={`num ${preview ? "inline-flex" : "hidden sm:inline-flex"} h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                    done ? "bg-ink text-paper" : active ? "bg-stamp text-white" : "bg-well text-pencil"
                  }`}
                >
                  {done ? <Check size={12} strokeWidth={3} aria-hidden /> : i + 1}
                </span>
                <span className={`truncate text-[12.5px] font-semibold sm:text-[14px] ${active ? "text-stamp" : done ? "text-ink" : "text-pencil"}`}>
                  {t.stages[s]}
                </span>
                {active && <Waveform className="ml-0.5 text-stamp" />}
              </div>
              {preview && <p className="mt-1 text-[13px] leading-[18px] text-pencil">{t.stageHelp[s]}</p>}
              <div className={`mt-2 -space-x-1.5 ${preview ? "flex" : "hidden sm:flex"}`}>
                {agents.map((a) => (
                  <AgentAvatar
                    key={a.id}
                    id={a.id}
                    size={24}
                    working={active && lastFrom === a.id}
                    dim={!preview && !done && !active}
                  />
                ))}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="sr-only" aria-live="polite">
        {running && stage && stage !== "done" ? t.stageHelp[stage] : stage === "done" ? t.stageHelp.done : ""}
      </p>

      {running && (
        <div className="mt-5 rounded-[var(--r-float)] border border-rule bg-leaf/60 px-4 py-3">
          <div className="flex items-center gap-2 text-[13px] text-pencil">
            <Waveform className="text-stamp" />
            {stage && stage !== "done" ? t.stageHelp[stage] : t.waiting}
          </div>
          <ol className="mt-2 space-y-1.5" aria-hidden>
            {recent.map((m) => {
              const a = AGENT_BY_ID[m.from];
              return (
                <li key={m.id} className="fade-in flex min-w-0 items-baseline gap-2 text-[14px] leading-[21px]">
                  <span className="shrink-0 font-semibold text-ink-2">{a.name}</span>
                  <span className="truncate text-ink">{m.text}</span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
