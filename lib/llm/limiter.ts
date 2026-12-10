// Tiny concurrency gate per provider, so free-tier per-minute limits are respected.
type Task<T> = () => Promise<T>;

export function createLimiter(max: number) {
  let active = 0;
  const queue: (() => void)[] = [];
  const next = () => {
    if (active >= max) return;
    const run = queue.shift();
    if (run) run();
  };
  return function limit<T>(task: Task<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      queue.push(() => {
        active++;
        task().then(resolve, reject).finally(() => {
          active--;
          next();
        });
      });
      next();
    });
  };
}

/** A positive number from an env value, or the default when it is missing or not a positive number. */
export function envNumber(v: string | undefined, fallback: number): number {
  const x = Number(v);
  return v && Number.isFinite(x) && x > 0 ? x : fallback;
}

export const limiters = {
  gemini: createLimiter(envNumber(process.env.DESK_GEMINI_CONCURRENCY, 2)),
  groq: createLimiter(envNumber(process.env.DESK_GROQ_CONCURRENCY, 3)),
};
