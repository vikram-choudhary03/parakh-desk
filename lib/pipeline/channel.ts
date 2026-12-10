// Live event stream for a desk run: memos pushed by agents while a stage is still working
// are yielded in order, then the stage's result is returned.

import type { StreamEvent } from "@/lib/types";

export interface Channel {
  /** Queue an event; it is yielded by the next `during` call. */
  push: (e: StreamEvent) => void;
  /** Yield queued events until `p` settles, then return its value (or throw its error). */
  during: <T>(p: Promise<T>) => AsyncGenerator<StreamEvent, T>;
}

export function channel(): Channel {
  const queue: StreamEvent[] = [];
  let wake: (() => void) | null = null;

  const push = (e: StreamEvent) => {
    queue.push(e);
    wake?.();
  };

  async function* during<T>(p: Promise<T>): AsyncGenerator<StreamEvent, T> {
    let settled = false;
    let value: T | undefined;
    let error: unknown;
    p.then(
      (v) => {
        value = v;
        settled = true;
        wake?.();
      },
      (e) => {
        error = e;
        settled = true;
        wake?.();
      },
    );
    for (;;) {
      while (queue.length) yield queue.shift() as StreamEvent;
      if (settled) break;
      await new Promise<void>((resolve) => (wake = resolve));
      wake = null;
    }
    while (queue.length) yield queue.shift() as StreamEvent;
    if (error) throw error;
    return value as T;
  }

  return { push, during };
}
