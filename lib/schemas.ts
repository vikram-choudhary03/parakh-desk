// zod schemas for every structured LLM output. Converted to JSON Schema for the providers,
// then used again to validate what comes back. Kept flat (no unions) so every provider accepts them.
import { z } from "zod";

export const ClaimOut = z.object({
  text: z.string().describe("One plain-English sentence."),
  evidenceId: z.string().describe("Exactly one evidence id, e.g. E7."),
  quote: z.string().describe("The exact words copied from that evidence passage."),
});
export type ClaimOut = z.infer<typeof ClaimOut>;

export const ChiefTriage = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      scopes: z.array(z.string()).describe("NSE symbols of the affected stocks, or MACRO."),
      eventType: z.string().describe("snake_case label, e.g. rate_hike, fraud_allegation, results, other"),
    }),
  ),
});

export const ChiefDiff = z.object({
  notes: z.array(z.object({ ticker: z.string(), because: z.string() })),
});

export const ScoutExtraction = z.object({
  passages: z.array(z.object({ ticker: z.string().describe("Ticker or MACRO"), text: z.string() })),
});

export const SentinelVerdict = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      injection: z.boolean(),
      manipulation: z.boolean(),
      reason: z.string(),
    }),
  ),
});

export const VerifierOutput = z.object({
  verdict: z.enum(["CONFIRMED", "NOT_FOUND", "CONTRADICTED"]),
  supportingUrls: z.array(z.string()),
  note: z.string(),
});

export const DebateClaims = z.object({
  stocks: z.array(z.object({ ticker: z.string(), claims: z.array(ClaimOut) })),
});

export const JudgeOutput = z.object({
  stocks: z.array(
    z.object({
      ticker: z.string(),
      adjustmentPts: z.number().describe("Integer from -15 to 15"),
      thesis: z.string(),
      reasons: z.array(ClaimOut),
      risks: z.array(ClaimOut),
    }),
  ),
});

export const WhatIfOutput = z.object({
  stocks: z.array(z.object({ ticker: z.string(), adjustmentPts: z.number(), because: z.string() })),
});

const Bilingual = z.object({ en: z.string(), hi: z.string() });
const BeginnerBulletOut = z.object({ text: z.string(), claimId: z.string() });
const BeginnerViewOut = z.object({
  verdict: z.string(),
  why: z.array(BeginnerBulletOut),
  risks: z.array(BeginnerBulletOut),
  meansForYou: z.string(),
  tipNote: z.string(),
});
export const ExplainerOutput = z.object({
  overall: Bilingual,
  stocks: z.array(
    z.object({
      ticker: z.string(),
      en: z.string(),
      hi: z.string(),
      beginner: z.object({ en: BeginnerViewOut, hi: BeginnerViewOut }),
    }),
  ),
});

export function toJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const js = z.toJSONSchema(schema, { target: "draft-7" }) as Record<string, unknown>;
  delete js.$schema;
  return js;
}
