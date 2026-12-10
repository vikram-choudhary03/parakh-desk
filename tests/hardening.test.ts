// Edge cases found in code review: duplicate tip evidence, bad RSS dates, bad env values,
// and the shared 429 reply.
import { describe, expect, it } from "vitest";
import type { EvidenceItem } from "@/lib/types";
import { assignIds, evidenceKey } from "@/lib/evidence/store";
import { isoOrEmpty } from "@/lib/data/news";
import { envNumber } from "@/lib/llm/limiter";
import { SESSION_ID_RE, tooManyRequests } from "@/lib/ratelimit";

const tip = (ticker: string): Omit<EvidenceItem, "id"> => ({
  ticker, kind: "feed", source: "Tip · social", url: "", fetchedAt: "2026-12-10T03:00:00Z",
  tier: "T3", passages: ["RBI hikes repo rate by 50 bps"], status: "unverified", origin: "user",
});

describe("tip evidence ids", () => {
  it("keeps one item per stock when a tip names two stocks", () => {
    const out = assignIds([tip("SBIN"), tip("HDFCBANK")]);
    expect(out.map((e) => [e.id, e.ticker])).toEqual([["E1", "SBIN"], ["E2", "HDFCBANK"]]);
    expect(evidenceKey(out[0])).not.toBe(evidenceKey(out[1]));
  });

  it("still drops an exact duplicate and reuses an existing id", () => {
    const first = assignIds([tip("SBIN")]);
    expect(assignIds([tip("SBIN"), tip("SBIN")], first).map((e) => e.id)).toEqual(["E1"]);
  });
});

describe("news dates", () => {
  it("turns a missing or broken RSS date into an empty string instead of throwing", () => {
    expect(isoOrEmpty("Tue, 09 Dec 2026 10:00:00 GMT")).toBe("2026-12-09T10:00:00.000Z");
    expect(isoOrEmpty("not a date")).toBe("");
    expect(isoOrEmpty(undefined)).toBe("");
  });
});

describe("env numbers", () => {
  it("falls back to the default for missing, zero, negative or non-numeric values", () => {
    expect(envNumber("9000", 7000)).toBe(9000);
    expect(envNumber(undefined, 7000)).toBe(7000);
    expect(envNumber("abc", 7000)).toBe(7000);
    expect(envNumber("0", 7000)).toBe(7000);
    expect(envNumber("-5", 7000)).toBe(7000);
  });
});

describe("API helpers", () => {
  it("accepts only safe session ids", () => {
    expect(SESSION_ID_RE.test("s_abc12345")).toBe(true);
    expect(SESSION_ID_RE.test("short")).toBe(false);
    expect(SESSION_ID_RE.test("../../etc/passwd")).toBe(false);
  });

  it("answers 429 with Retry-After and a plain message", async () => {
    const res = tooManyRequests({ ok: false, retryInSec: 42 }, "Too many runs.");
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("42");
    expect(await res.json()).toEqual({ error: "Too many runs. Try again in 42 seconds.", retryInSec: 42 });
  });
});
