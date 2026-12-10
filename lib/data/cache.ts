// Small in-memory TTL cache for market data (10 minutes by default).
// Concurrent callers for the same key share one in-flight promise.

const store = new Map<string, { at: number; value: Promise<unknown> }>();

export const MARKET_TTL_MS = 10 * 60 * 1000;

export function cached<T>(key: string, fn: () => Promise<T>, ttlMs = MARKET_TTL_MS): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = fn().catch((err) => {
    store.delete(key); // never cache failures
    throw err;
  });
  store.set(key, { at: Date.now(), value });
  return value;
}

export function clearCache(): void {
  store.clear();
}

/** Rejects after ms with a clear message. */
export function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const t = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms} ms`)), ms);
  });
  return Promise.race([p, t]).finally(() => clearTimeout(timer)) as Promise<T>;
}
