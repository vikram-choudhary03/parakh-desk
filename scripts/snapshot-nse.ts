// Run locally: npx tsx scripts/snapshot-nse.ts
// Saves a real snapshot of NSE MCP, NSE filings and Yahoo data for all 10 tickers to
// data/nse-snapshot/snapshot.json. The app uses it only when live calls fail.

import { writeFileSync, mkdirSync } from "node:fs";
import { TICKERS, type Ticker } from "../lib/types";
import { UNIVERSE, INDEX_YAHOO } from "../lib/data/universe";
import { nse } from "../lib/data/nseMcp";
import { getAnnouncements, getCorpInfo } from "../lib/data/nseFilings";
import { getDailySeries, getFundamentals } from "../lib/data/yahoo";

const ymd = (d: Date) => d.toISOString().slice(0, 10);

async function settle<T>(p: Promise<T>, label: string): Promise<T | undefined> {
  try {
    return await p;
  } catch (e) {
    console.warn(`  ! ${label}: ${(e as Error).message}`);
    return undefined;
  }
}

async function main() {
  const fetchedAt = new Date().toISOString();
  const from = ymd(new Date(Date.now() - 365 * 86400_000));
  const to = ymd(new Date());
  const tickers: Record<string, unknown> = {};
  for (const t of TICKERS as readonly Ticker[]) {
    console.log(`fetching ${t}`);
    const y = UNIVERSE[t].yahoo;
    const [quote, vsIndex, volatility, performance, corpActions, corpInfo, announcements, fundamentals, series] =
      await Promise.all([
        settle(nse.quote(t), `${t} quote`),
        settle(nse.vsIndex(t), `${t} vsIndex`),
        settle(nse.volatility(t), `${t} volatility`),
        settle(nse.performance(t), `${t} performance`),
        settle(nse.corporateActions(t, from, to), `${t} corp actions`),
        settle(getCorpInfo(t), `${t} corp info`),
        settle(getAnnouncements(t), `${t} announcements`),
        settle(getFundamentals(y), `${t} fundamentals`),
        settle(getDailySeries(y), `${t} series`),
      ]);
    tickers[t] = {
      quote, vsIndex, volatility, performance, corpActions, corpInfo,
      announcements: announcements?.slice(0, 8), fundamentals, series,
    };
  }
  const [index, indexSeries] = await Promise.all([
    settle(nse.indexQuote("NIFTY 50"), "index quote"),
    settle(getDailySeries(INDEX_YAHOO), "index series"),
  ]);
  mkdirSync("data/nse-snapshot", { recursive: true });
  writeFileSync("data/nse-snapshot/snapshot.json", JSON.stringify({ fetchedAt, index, indexSeries, tickers }));
  console.log(`saved data/nse-snapshot/snapshot.json (fetched ${fetchedAt})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
