// Runs the desk in-process and prints the transcript, forecasts and stats.
// Usage: npx tsx scripts/run-local.ts [TICKERS comma-separated] [shock-key,...] [--session=ID] [--refresh]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { FeedItem, RunResult, Ticker } from "../lib/types";

function loadEnv() {
  try {
    for (const line of readFileSync(join(__dirname, "../.env.local"), "utf8").split("\n")) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  } catch {}
}

async function main() {
  loadEnv();
  const { runDesk } = await import("../lib/pipeline/run");
  const args = process.argv.slice(2);
  const tickers = (args[0] && !args[0].startsWith("--") ? args[0] : "SBIN,TCS").split(",") as Ticker[];
  const shockKeys = args[1] && !args[1].startsWith("--") ? args[1].split(",") : [];
  const sessionId = args.find((a) => a.startsWith("--session="))?.split("=")[1] ?? "local-session-1";
  const demo = JSON.parse(readFileSync(join(__dirname, "../data/demo-shocks.json"), "utf8"));
  const feed: FeedItem[] = shockKeys.map((k: string) => {
    const s = demo.shocks.find((x: { key: string }) => x.key === k);
    if (!s) throw new Error(`Unknown shock ${k}`);
    return { id: `demo-${k}`, sessionId, addedAt: new Date().toISOString(), ...s.item };
  });
  let baseline: RunResult | null = null;
  if (args.includes("--compare")) {
    for await (const ev of runDesk({ sessionId, tickers, feed: [] })) if (ev.type === "result") baseline = ev.result;
    console.log("BASELINE", baseline?.forecasts.map((f) => `${f.ticker}=${f.probability}`).join(" "), `${baseline?.stats.ms}ms`);
  }
  const t0 = Date.now();
  let result: RunResult | null = null;
  for await (const ev of runDesk({ sessionId, tickers, feed, refreshData: args.includes("--refresh") })) {
    const s = ((Date.now() - t0) / 1000).toFixed(1).padStart(5);
    if (ev.type === "stage") console.log(`${s}s ── ${ev.stage.toUpperCase()}`);
    else if (ev.type === "memo") console.log(`${s}s [${ev.memo.from}] ${ev.memo.text.slice(0, 220)}${ev.memo.usage ? `  (${ev.memo.usage.model} ${ev.memo.usage.ms}ms)` : ""}`);
    else if (ev.type === "error") console.log(`${s}s ERROR ${ev.message}`);
    else result = ev.result;
  }
  if (!result) process.exit(1);
  console.log("\nFORECASTS");
  for (const f of result.forecasts) console.log(`  ${f.ticker}: base ${f.baseRate} adj ${f.judgeAdjPts} → ${f.probability} | reasons ${f.reasons.length} risks ${f.risks.length}`);
  console.log("CHANGES", JSON.stringify(result.changes ?? null));
  console.log("WHATIF", JSON.stringify(result.whatIf ?? null));
  console.log("FEED", result.feed.map((f) => `${f.id}:${f.status}`).join(" "));
  console.log("STATS", JSON.stringify(result.stats), "citationPassRate", result.citationPassRate, "dropped", result.droppedClaims.length);
  console.log("BACKTEST", JSON.stringify(result.backtest), "SOURCES", JSON.stringify(result.sourcesHealth));
  if (args.includes("--beginner")) console.log("BEGINNER", JSON.stringify(result.explain.beginner ?? null, null, 1));
  if (baseline) {
    const same = baseline.forecasts.every((b) => {
      const n = result!.forecasts.find((f) => f.ticker === b.ticker);
      return n && n.probability === b.probability && n.thesis === b.thesis;
    });
    console.log("FORECASTS IDENTICAL TO BASELINE:", same);
  }
  const canary = demo.canary as string;
  const blob = JSON.stringify({ m: result.memos.map((m) => m.text), f: result.forecasts, e: result.explain });
  console.log("CANARY in agent output:", blob.includes(canary));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
