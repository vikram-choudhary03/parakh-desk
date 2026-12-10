import Groq from "groq-sdk";
import type { RawCall } from "./gemini";

let client: Groq | null = null;
export function groqAvailable(): boolean {
  return Boolean(process.env.GROQ_API_KEY);
}
function groq(): Groq {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not set");
  client ??= new Groq({ apiKey, maxRetries: 0 });
  return client;
}

export async function groqCall(opts: {
  model: string;
  system: string;
  user: string;
  jsonSchema?: Record<string, unknown>;
  reasoning: string;
  timeoutMs: number;
}): Promise<RawCall> {
  const isOss = opts.model.startsWith("openai/gpt-oss");
  const res = await groq().chat.completions.create(
    {
      model: opts.model,
      temperature: 0,
      messages: [
        { role: "system", content: opts.system },
        {
          role: "user",
          content: opts.jsonSchema
            ? `${opts.user}\n\nReturn JSON matching this JSON Schema:\n${JSON.stringify(opts.jsonSchema)}`
            : opts.user,
        },
      ],
      ...(opts.jsonSchema ? { response_format: { type: "json_object" as const } } : {}),
      ...(isOss ? { reasoning_effort: (opts.reasoning === "medium" ? "medium" : "low") as "low" | "medium", include_reasoning: false } : {}),
    },
    { signal: AbortSignal.timeout(opts.timeoutMs) },
  );
  return {
    text: res.choices[0]?.message?.content ?? "",
    inTok: res.usage?.prompt_tokens ?? 0,
    outTok: res.usage?.completion_tokens ?? 0,
  };
}
