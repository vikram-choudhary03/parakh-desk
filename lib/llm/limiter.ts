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

const n = (v: string | undefined, d: number) => (v && Number(v) > 0 ? Number(v) : d);
export const limiters = {
  gemini: createLimiter(n(process.env.DESK_GEMINI_CONCURRENCY, 2)),
  groq: createLimiter(n(process.env.DESK_GROQ_CONCURRENCY, 3)),
};
