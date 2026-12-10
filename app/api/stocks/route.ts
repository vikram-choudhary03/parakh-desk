// GET /api/stocks — every company listed on NSE as [symbol, name] rows, for the stock search
// and for spotting a company in a pasted tip. From NSE's published list, refreshed daily.

import { listedStocks } from "@/lib/data/listed";
import { cleanCompanyName } from "@/lib/data/universe";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/ratelimit";

export async function GET(req: Request) {
  const rl = await rateLimit(`stocks:${clientIp(req)}`, 60, 60);
  if (!rl.ok) {
    return tooManyRequests(rl);
  }
  const { rows, live } = await listedStocks();
  return Response.json(
    { live, rows: rows.map(([s, n]) => [s, cleanCompanyName(n)]) },
    { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } },
  );
}
