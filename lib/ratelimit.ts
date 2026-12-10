// Fixed-window rate limiter on top of the key-value store (keeps free quotas safe on a
// public link: e.g. 20 desk runs per IP per hour).

import { kvIncr } from "@/lib/store/redis";

export async function rateLimit(
  key: string,
  limit: number,
  windowSec: number,
): Promise<{ ok: boolean; retryInSec: number }> {
  const bucket = Math.floor(Date.now() / 1000 / windowSec);
  const n = await kvIncr(`rl:${key}:${bucket}`, windowSec);
  if (n <= limit) return { ok: true, retryInSec: 0 };
  const retryInSec = (bucket + 1) * windowSec - Math.floor(Date.now() / 1000);
  return { ok: false, retryInSec: Math.max(1, retryInSec) };
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "local").trim();
}
