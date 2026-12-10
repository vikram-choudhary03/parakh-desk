// Key-value store: Upstash Redis when configured, otherwise an in-memory Map, so the
// app never fails just because Redis is missing.

import { Redis } from "@upstash/redis";

const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;

const redis = url && token ? new Redis({ url, token }) : null;
const mem = new Map<string, { value: unknown; expires: number }>();

export const storeKind: "upstash" | "memory" = redis ? "upstash" : "memory";

export async function kvGet<T>(key: string): Promise<T | null> {
  if (redis) {
    try {
      return ((await redis.get<T>(key)) ?? null) as T | null;
    } catch {
      /* fall through to memory */
    }
  }
  const hit = mem.get(key);
  if (!hit) return null;
  if (hit.expires && hit.expires < Date.now()) {
    mem.delete(key);
    return null;
  }
  return hit.value as T;
}

export async function kvSet(key: string, value: unknown, ttlSec?: number): Promise<void> {
  if (redis) {
    try {
      if (ttlSec) await redis.set(key, value, { ex: ttlSec });
      else await redis.set(key, value);
      return;
    } catch {
      /* fall through to memory */
    }
  }
  mem.set(key, { value, expires: ttlSec ? Date.now() + ttlSec * 1000 : 0 });
}

/** Atomic-ish counter with expiry, used by the rate limiter. */
export async function kvIncr(key: string, ttlSec: number): Promise<number> {
  if (redis) {
    try {
      const n = await redis.incr(key);
      if (n === 1) await redis.expire(key, ttlSec);
      return n;
    } catch {
      /* fall through */
    }
  }
  const cur = (await kvGet<number>(key)) ?? 0;
  const hit = mem.get(key);
  const remaining = hit?.expires ? Math.max(1, Math.ceil((hit.expires - Date.now()) / 1000)) : ttlSec;
  await kvSet(key, cur + 1, cur === 0 ? ttlSec : remaining);
  return cur + 1;
}

export async function kvPing(): Promise<boolean> {
  if (!redis) return true;
  try {
    return (await redis.ping()) === "PONG";
  } catch {
    return false;
  }
}
