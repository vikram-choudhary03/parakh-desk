import type { AnalyzeRequest, StreamEvent } from "@/lib/types";

/** POSTs to /api/analyze and yields each NDJSON StreamEvent as it arrives. */
export async function* streamAnalyze(
  req: AnalyzeRequest,
  signal?: AbortSignal,
): AsyncGenerator<StreamEvent> {
  const res = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
    signal,
  });
  if (!res.ok || !res.body) {
    let retry: number | undefined;
    const ra = res.headers.get("retry-after");
    if (ra && !Number.isNaN(Number(ra))) retry = Number(ra);
    // Show the server's plain-language reason (e.g. "XYZ is not listed on NSE") when it gives one.
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    const reason = typeof body?.error === "string" && body.error !== "Invalid request" ? body.error.slice(0, 200) : "";
    yield {
      type: "error",
      message: res.status === 429 ? "busy" : reason || `HTTP ${res.status}`,
      retryInSec: res.status === 429 ? (retry ?? 30) : undefined,
    };
    return;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      try {
        yield JSON.parse(line) as StreamEvent;
      } catch {
        // ignore a malformed line rather than breaking the run
      }
    }
  }
  const tail = buf.trim();
  if (tail) {
    try {
      yield JSON.parse(tail) as StreamEvent;
    } catch {
      /* ignore */
    }
  }
}
