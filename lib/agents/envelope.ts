// Desk memo envelope (openbot pattern: typed sender/recipient, replyTo, expectsReply).
import { randomUUID } from "node:crypto";
import type { AgentId, DeskMemo, MemoKind, Stage, StreamEvent, Ticker } from "@/lib/types";
import type { CallUsage } from "@/lib/llm";

export function memo<P = unknown>(m: {
  runId: string;
  from: AgentId;
  to?: AgentId | "desk";
  kind: MemoKind;
  stage: Stage;
  text: string;
  ticker?: Ticker;
  payload?: P;
  evidenceIds?: string[];
  replyTo?: string;
  expectsReply?: boolean;
  usage?: CallUsage;
}): DeskMemo<P> {
  return {
    id: randomUUID(),
    runId: m.runId,
    from: m.from,
    to: m.to ?? "desk",
    kind: m.kind,
    stage: m.stage,
    ticker: m.ticker,
    text: m.text,
    payload: m.payload,
    evidenceIds: m.evidenceIds ?? [],
    replyTo: m.replyTo,
    expectsReply: m.expectsReply ?? m.kind === "request",
    at: new Date().toISOString(),
    usage: m.usage
      ? { provider: m.usage.provider, model: m.usage.model, inTok: m.usage.inTok, outTok: m.usage.outTok, ms: m.usage.ms, cached: m.usage.cached }
      : undefined,
  };
}

export function encodeEvent(e: StreamEvent): string {
  return `${JSON.stringify(e)}\n`;
}
