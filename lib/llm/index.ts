// One entry point for every LLM call: callAgent(). Handles provider choice, fallback,
// retries with backoff, JSON validation and usage accounting.
import type { z } from "zod";
import type { AgentProfile } from "@/lib/types";
import { buildSystemPrompt } from "@/lib/agents/prompt";
import { toJsonSchema } from "@/lib/schemas";
import { geminiCall, type RawCall } from "./gemini";
import { groqAvailable, groqCall } from "./groq";
import { envNumber, limiters } from "./limiter";
import { listPriceUsd } from "./pricing";

/** The last-resort model for every agent. */
export const FALLBACK_MODEL = "gemini-3.5-flash-lite";
/** Rough characters per token, used to estimate a prompt's size before sending it. */
const CHARS_PER_TOKEN = 3.5;
/** Room left for the model's answer when estimating a call's tokens. */
const ANSWER_TOKENS = 1500;
/** How long to ask the user to wait when every provider is rate-limited. */
const BUSY_RETRY_SEC = 60;

export interface CallUsage {
  provider: string;
  model: string;
  inTok: number;
  outTok: number;
  ms: number;
  cached: boolean;
  listUsd: number;
}

export interface CallResult<T> {
  data: T;
  usage: CallUsage;
}

export class DeskBusyError extends Error {
  constructor(public retryInSec: number) {
    super(`The free model quota is busy. Try again in about ${retryInSec} seconds.`);
  }
}

type Target = { provider: "gemini" | "groq"; model: string };

function targets(p: AgentProfile): Target[] {
  const list: Target[] = [];
  if (p.provider === "gemini" || p.provider === "groq") list.push({ provider: p.provider, model: p.model });
  if (p.fallback) list.push(p.fallback);
  // Gemini Flash-Lite is the last resort for every LLM agent.
  list.push({ provider: "gemini", model: FALLBACK_MODEL });
  const seen = new Set<string>();
  return list.filter((t) => {
    if (t.provider === "groq" && !groqAvailable()) return false;
    const k = `${t.provider}:${t.model}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function statusOf(e: unknown): number {
  const err = e as { status?: number; code?: number; message?: string };
  if (typeof err?.status === "number") return err.status;
  if (typeof err?.code === "number") return err.code;
  const m = String(err?.message ?? "");
  const hit = m.match(/\b(429|500|502|503|504)\b/);
  if (hit) return Number(hit[1]);
  if (/timeout|aborted/i.test(m)) return 408;
  return 0;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function parseJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try {
    return JSON.parse(t);
  } catch {
    const start = t.indexOf("{");
    const end = t.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(t.slice(start, end + 1));
    throw new Error("Model did not return JSON");
  }
}

export async function callAgent<S extends z.ZodType>(opts: {
  profile: AgentProfile;
  input: string;
  schema: S;
  timeoutMs?: number;
}): Promise<CallResult<z.infer<S>>> {
  const { profile, input, schema } = opts;
  const system = buildSystemPrompt(profile);
  const jsonSchema = toJsonSchema(schema);
  // Groq's free tier allows 8,000 tokens per minute per model (prompt + answer).
  // Prompts that cannot fit go straight to Gemini instead of failing first.
  const estTokens = Math.ceil((system.length + input.length + JSON.stringify(jsonSchema).length) / CHARS_PER_TOKEN) + ANSWER_TOKENS;
  const groqBudget = envNumber(process.env.GROQ_TOKENS_PER_CALL, 7000);
  const list = targets(profile).filter((t) => t.provider !== "groq" || estTokens <= groqBudget);
  let lastErr: unknown = null;
  let busy = false;

  for (const t of list) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const started = Date.now();
      try {
        const call = () =>
          (t.provider === "groq" ? groqCall : geminiCall)({
            model: t.model,
            system,
            user: input,
            jsonSchema,
            reasoning: profile.reasoning,
            timeoutMs: opts.timeoutMs ?? (t.model.includes("lite") ? 45_000 : 90_000),
          });
        const raw: RawCall = await limiters[t.provider](call);
        const parsed = schema.safeParse(parseJson(raw.text));
        if (!parsed.success) throw Object.assign(new Error(`Bad JSON shape: ${parsed.error.issues[0]?.message}`), { status: 422 });
        return {
          data: parsed.data,
          usage: {
            provider: t.provider,
            model: t.model,
            inTok: raw.inTok,
            outTok: raw.outTok,
            ms: Date.now() - started,
            cached: false,
            listUsd: listPriceUsd(t.model, raw.inTok, raw.outTok),
          },
        };
      } catch (e) {
        lastErr = e;
        const s = statusOf(e);
        if (s === 429) busy = true;
        // Groq's limit window is a full minute: move to the next provider instead of waiting.
        if (s === 429 && t.provider === "groq") break;
        const retryable = s === 429 || s === 408 || s >= 500 || s === 422;
        if (!retryable || attempt === 2) break; // move to next target
        await sleep(s === 429 ? 4000 * (attempt + 1) : 1200 * (attempt + 1));
      }
    }
  }
  if (busy) throw new DeskBusyError(BUSY_RETRY_SEC);
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}
