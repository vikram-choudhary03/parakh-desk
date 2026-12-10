// Creates (or updates) the Parakh voice agent on Bolna from agents/voice-host.md.
// Usage: npx tsx scripts/bolna-agent.ts            (create, saves BOLNA_AGENT_ID to .env.local)
//        npx tsx scripts/bolna-agent.ts --update   (update the agent in BOLNA_AGENT_ID, e.g. after APP_URL is known)
// Never prints keys.
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const envPath = join(__dirname, "../.env.local");
for (const line of readFileSync(envPath, "utf8").split("\n")) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}

async function main() {
  const { getProfile } = await import("../lib/agents/profiles.generated");
  const { buildSystemPrompt } = await import("../lib/agents/prompt");
  const key = process.env.BOLNA_API_KEY;
  if (!key) throw new Error("BOLNA_API_KEY missing in .env.local");
  const appUrl = process.env.APP_URL?.replace(/\/$/, "");
  const p = getProfile("voice-host");
  // Voice prompt: identity + remit + the profile body ({briefing} and {session_id} are Bolna prompt variables).
  const systemPrompt = buildSystemPrompt(p).replace(/\n- Reply with JSON only[^\n]*/, "");

  const tools = appUrl
    ? {
        tools: [
          {
            name: "get_desk_briefing",
            description: "Use when the caller asks about a specific stock or the latest desk view and the briefing in your prompt does not cover it or may be out of date.",
            pre_call_message: "One moment, let me check the desk's latest notes.",
            parameters: {
              type: "object",
              properties: {
                ticker: { type: "string", description: "NSE ticker such as SBIN, TCS, HDFCBANK" },
                lang: { type: "string", description: "en or hi, the language the caller is using" },
                session_id: { type: "string", description: "The desk session id from the prompt" },
              },
              required: ["session_id"],
            },
            key: "custom_task",
          },
        ],
        tools_params: {
          get_desk_briefing: {
            method: "GET",
            url: `${appUrl}/api/voice/briefing`,
            api_token: null,
            param: JSON.stringify({ ticker: "%(ticker)s", lang: "%(lang)s", session_id: "%(session_id)s" }),
          },
        },
      }
    : null;

  const body = {
    agent_config: {
      agent_name: "Parakh Desk Voice",
      agent_welcome_message:
        "Namaste! I am the Parakh voice. Ask me about the stocks the desk just researched, in Hindi or English. This is education, not investment advice.",
      tasks: [
        {
          task_type: "conversation",
          toolchain: { execution: "parallel", pipelines: [["transcriber", "llm", "synthesizer"]] },
          tools_config: {
            llm_agent: {
              agent_type: "simple_llm_agent",
              agent_flow_type: "streaming",
              llm_config: { provider: "google", model: "gemini-3.1-flash-lite", max_tokens: 220, temperature: 0.3 },
            },
            synthesizer: {
              provider: "sarvam",
              provider_config: { voice: "Simran", voice_id: "simran", model: "bulbul:v3", language: "hi" },
              stream: true,
              buffer_size: 250,
              audio_format: "wav",
            },
            transcriber: { provider: "sarvam", model: "saaras:v4", language: "hi", stream: true, encoding: "linear16", sampling_rate: 16000, endpointing: 250 },
            input: { provider: "plivo", format: "wav" },
            output: { provider: "plivo", format: "wav" },
            api_tools: tools,
          },
          task_config: { call_terminate: 300, hangup_after_silence: 20 },
        },
      ],
    },
    agent_prompts: { task_1: { system_prompt: systemPrompt } },
  };

  const update = process.argv.includes("--update");
  const agentId = process.env.BOLNA_AGENT_ID;
  if (update && !agentId) throw new Error("BOLNA_AGENT_ID missing; create the agent first.");
  const url = update ? `https://api.bolna.ai/v2/agent/${agentId}` : "https://api.bolna.ai/v2/agent";
  const r = await fetch(url, {
    method: update ? "PUT" : "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`Bolna ${r.status}: ${text.slice(0, 500)}`);
  const json = JSON.parse(text) as { agent_id?: string; state?: string };
  console.log(`Bolna agent ${update ? "updated" : "created"}: ${json.agent_id ?? agentId} (${json.state ?? "ok"})${appUrl ? " with briefing tool" : " without tool (APP_URL not set yet)"}`);
  if (!update && json.agent_id && !agentId) {
    appendFileSync(envPath, `BOLNA_AGENT_ID=${json.agent_id}\n`);
    console.log("Saved BOLNA_AGENT_ID to .env.local");
  }
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
