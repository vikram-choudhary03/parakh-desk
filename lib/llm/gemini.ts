import { GoogleGenAI, ThinkingLevel } from "@google/genai";

let client: GoogleGenAI | null = null;
function ai(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set");
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

export interface RawCall {
  text: string;
  inTok: number;
  outTok: number;
}

const LEVEL: Record<string, ThinkingLevel> = {
  minimal: ThinkingLevel.MINIMAL,
  low: ThinkingLevel.LOW,
  medium: ThinkingLevel.MEDIUM,
};

export async function geminiCall(opts: {
  model: string;
  system: string;
  user: string;
  jsonSchema?: Record<string, unknown>;
  reasoning: string;
  timeoutMs: number;
}): Promise<RawCall> {
  const res = await ai().models.generateContent({
    model: opts.model,
    contents: [{ role: "user", parts: [{ text: opts.user }] }],
    config: {
      systemInstruction: opts.system,
      temperature: 0,
      ...(opts.jsonSchema
        ? { responseMimeType: "application/json", responseJsonSchema: opts.jsonSchema }
        : {}),
      ...(opts.model.includes("lite") ? {} : { thinkingConfig: { thinkingLevel: LEVEL[opts.reasoning] ?? ThinkingLevel.LOW } }),
      abortSignal: AbortSignal.timeout(opts.timeoutMs),
    },
  });
  const u = res.usageMetadata ?? {};
  return {
    text: res.text ?? "",
    inTok: u.promptTokenCount ?? 0,
    outTok: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
  };
}
