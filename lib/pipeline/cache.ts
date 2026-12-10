// Content-hash caches. Same input ⇒ same stored output, so a re-run whose evidence did not
// change gives byte-identical forecasts (key to the "held back" shock tests).
import { createHash } from "node:crypto";
import { kvGet, kvSet } from "@/lib/store/redis";

export function hashOf(value: unknown): string {
  return createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex").slice(0, 24);
}

const TTL = 60 * 60 * 24 * 3;

export async function cacheGet<T>(ns: string, key: string): Promise<T | null> {
  return (await kvGet<T>(`cache:${ns}:${key}`)) ?? null;
}

export async function cacheSet<T>(ns: string, key: string, value: T): Promise<void> {
  await kvSet(`cache:${ns}:${key}`, value, TTL);
}
