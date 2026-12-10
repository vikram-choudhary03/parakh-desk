// Saves NSE's official list of listed companies to lib/data/nse-listed.json.
// The app fetches the live list at run time; this saved copy is the fallback if NSE is unreachable.
// Run: npx tsx scripts/update-nse-list.ts

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { NSE_EQUITY_LIST_URL, parseEquityList } from "../lib/data/listed";

async function main() {
  const res = await fetch(NSE_EQUITY_LIST_URL, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`NSE list: HTTP ${res.status}`);
  const rows = parseEquityList(await res.text());
  if (rows.length < 1000) throw new Error(`NSE list looks too short (${rows.length} rows)`);
  const out = join(__dirname, "..", "lib", "data", "nse-listed.json");
  writeFileSync(out, JSON.stringify({ source: NSE_EQUITY_LIST_URL, savedAt: new Date().toISOString().slice(0, 10), rows }) + "\n");
  console.log(`Saved ${rows.length} NSE companies to ${out}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
