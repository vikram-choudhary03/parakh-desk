"use client";

import { AGENT_BY_ID } from "@/lib/client/agents";
import type { AgentId } from "@/lib/types";

export function Waveform({ className = "" }: { className?: string }) {
  return (
    <span className={`wave inline-flex items-center gap-[2px] ${className}`} aria-hidden>
      <span />
      <span />
      <span />
      <span />
    </span>
  );
}

export function AgentAvatar({
  id,
  size = 28,
  working = false,
  dim = false,
}: {
  id: AgentId;
  size?: number;
  working?: boolean;
  dim?: boolean;
}) {
  const a = AGENT_BY_ID[id];
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full font-semibold transition-opacity duration-200 ${dim ? "opacity-45" : ""}`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        background: `hsl(${a.hue} 42% 93%)`,
        color: `hsl(${a.hue} 48% 30%)`,
        boxShadow: working ? `0 0 0 2px var(--paper), 0 0 0 3.5px hsl(${a.hue} 48% 45%)` : `inset 0 0 0 1px hsl(${a.hue} 30% 82%)`,
      }}
      title={`${a.name}, ${a.title}`}
    >
      {a.initials}
    </span>
  );
}
