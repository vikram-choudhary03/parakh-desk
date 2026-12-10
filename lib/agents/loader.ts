// Strict, bounded validation of agent profiles (pattern taken from openbot's
// parseSaveAgentProfile: reject unknown keys, bound every string, known enums only).
import { createHash } from "node:crypto";
import matter from "gray-matter";
import { z } from "zod";
import type { AgentProfile } from "@/lib/types";

export const AGENT_IDS = [
  "chief", "scout", "sentinel", "verifier", "quant", "bull", "bear", "skeptic",
  "judge", "risk-officer", "compliance", "explainer", "voice-host",
] as const;

export const OUTPUT_SCHEMAS = [
  "ChiefTriage", "ScoutExtraction", "SentinelVerdict", "VerifierOutput",
  "DebateClaims", "JudgeOutput", "ExplainerOutput",
] as const;

const bounded = (max: number) => z.string().trim().min(1).max(max);
const provider = z.enum(["gemini", "groq"]);

export const FrontmatterSchema = z
  .object({
    id: z.enum(AGENT_IDS),
    name: bounded(40),
    title: bounded(60),
    description: bounded(300),
    avatar: z.object({ seed: bounded(40), hue: z.number().int().min(0).max(360) }).strict(),
    provider: z.enum(["gemini", "groq", "code"]),
    model: bounded(80),
    fallback: z.object({ provider, model: bounded(80) }).strict().optional(),
    reasoning: z.enum(["minimal", "low", "medium"]),
    tools: z.array(bounded(40)).max(10),
    access: z
      .object({ reads: z.array(bounded(40)).max(10), writes: z.array(bounded(40)).max(10) })
      .strict(),
    canChangeForecast: z.boolean(),
    outputSchema: z.enum(OUTPUT_SCHEMAS).nullable(),
    handoffTo: z.array(z.enum(AGENT_IDS)).max(12),
    voice: z.enum(["none", "bolna"]),
  })
  .strict();

/** Parse one agents/<id>.md file. Throws a readable error when the profile is invalid. */
export function parseProfile(fileName: string, raw: string): AgentProfile {
  const { data, content } = matter(raw);
  const parsed = FrontmatterSchema.safeParse(data);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
    throw new Error(`Invalid agent profile ${fileName}:\n  - ${issues.join("\n  - ")}`);
  }
  const fm = parsed.data;
  if (`${fm.id}.md` !== fileName) throw new Error(`Profile ${fileName} has id "${fm.id}"; file name must match.`);
  if (fm.provider !== "code" && fm.model === "code") throw new Error(`Profile ${fileName}: LLM agent needs a model id.`);
  const instructions = content.trim();
  if (instructions.length < 40 || instructions.length > 4000) {
    throw new Error(`Profile ${fileName}: instructions must be 40–4000 characters.`);
  }
  const version = createHash("sha256").update(raw).digest("hex").slice(0, 12);
  return { ...fm, version, instructions } as AgentProfile;
}
