// Pipeline stages that run as plain code: citation gate, forecasts, the event channel,
// the beginner view's number check, and shared formatters. No network or model calls.
import { describe, expect, it } from "vitest";
import type { EvidenceItem, QuantStats, StreamEvent } from "@/lib/types";
import type { TickerDebate } from "@/lib/pipeline/debate";
import { buildForecasts, checkCitations, judgePoints, probabilityFrom, toClaims } from "@/lib/pipeline/forecast";
import { channel } from "@/lib/pipeline/channel";
import { toBeginner } from "@/lib/pipeline/explain";
import { whatIfCandidate } from "@/lib/pipeline/whatif";
import { outOf100, plural, shorten, signedPct, wholePct } from "@/lib/format";

const evidence: EvidenceItem[] = [
  {
    id: "E1", ticker: "SBIN", kind: "quote", source: "NSE MCP", url: "https://www.nseindia.com", fetchedAt: "2026-12-10T03:00:00Z",
    tier: "T1", status: "admitted", origin: "live",
    passages: ["SBIN last traded at 1132.5 rupees on NSE, a change of 0.85% from the previous close."],
  },
  {
    id: "E2", ticker: "SBIN", kind: "fundamentals", source: "Yahoo Finance", url: "https://finance.yahoo.com", fetchedAt: "2026-12-10T03:00:00Z",
    tier: "T2", status: "admitted", origin: "live",
    passages: ["SBIN trailing P/E is 11.72 and profit margin is 18.4%."],
  },
  {
    id: "E3", ticker: "SBIN", kind: "feed", source: "Pasted tip", url: "", fetchedAt: "2026-12-10T03:00:00Z",
    tier: "T3", status: "unverified", origin: "user",
    passages: ["SBIN fraud of 5000 crore uncovered, CEO to resign"],
  },
];

const out = (text: string, evidenceId: string, quote: string) => ({ text, evidenceId, quote });

const debate = (adjustmentPts: number): TickerDebate => ({
  bull: [out("SBIN traded at 1132.5 rupees.", "E1", "last traded at 1132.5 rupees")],
  bear: [out("A 5000 crore fraud was found.", "E3", "fraud of 5000 crore uncovered")], // cites a held-back tip
  skeptic: [out("The P/E is 99.", "E2", "trailing P/E is 11.72")], // invented number
  bullRebuttal: [],
  bearRebuttal: [],
  judge: {
    adjustmentPts,
    thesis: "Steady bank with a low P/E.",
    reasons: [out("The trailing P/E is 11.72.", "E2", "trailing P/E is 11.72")],
    risks: [out("The price moved 0.85% in a day.", "E1", "a change of 0.85%")],
  },
});

const quant: QuantStats[] = [
  { ticker: "SBIN", baseRate: 0.57, momentum20d: 0.01, vol: 0.22, beta: 1.1, correlation: 0.7, lastClose: 1132.5, indexLastClose: 24500, windows: 480 },
];

describe("citation gate", () => {
  it("builds stable claim ids for every debate role", () => {
    const ids = toClaims("SBIN", debate(5)).map((c) => c.id);
    expect(ids).toEqual(["SBIN-bull-0", "SBIN-bear-0", "SBIN-skeptic-0", "SBIN-reason-0", "SBIN-risk-0"]);
  });

  it("keeps sourced claims, drops invented numbers and claims that cite a held-back tip", () => {
    const r = checkCitations(["SBIN"], new Map([["SBIN", debate(5)]]), evidence);
    expect(r.total).toBe(5);
    expect(r.valid.map((c) => c.id)).toEqual(["SBIN-bull-0", "SBIN-reason-0", "SBIN-risk-0"]);
    const reasons = Object.fromEntries(r.dropped.map((c) => [c.id, c.dropReason]));
    expect(reasons["SBIN-bear-0"]).toBe("held_back_evidence");
    expect(reasons["SBIN-skeptic-0"]).toBe("number_not_found");
    expect(r.passRate).toBeCloseTo(3 / 5);
  });

  it("reports a full pass when there is nothing to check", () => {
    expect(checkCitations(["SBIN"], new Map(), evidence)).toMatchObject({ total: 0, passRate: 1 });
  });
});

describe("forecasts", () => {
  it("caps the Judge and treats a missing or broken adjustment as zero", () => {
    expect(judgePoints(40)).toBe(15);
    expect(judgePoints(-40)).toBe(-15);
    expect(judgePoints(4.6)).toBe(5);
    expect(judgePoints(Number.NaN)).toBe(0);
    expect(judgePoints(undefined)).toBe(0);
    expect(probabilityFrom(0.5, Number.NaN)).toBe(0.5);
  });

  it("sets base rate + Judge points and keeps only the Judge's validated claims", () => {
    const { valid } = checkCitations(["SBIN"], new Map([["SBIN", debate(5)]]), evidence);
    const [f] = buildForecasts(["SBIN"], quant, new Map([["SBIN", debate(5)]]), valid, "2026-12-10T00:00:00.000Z");
    expect(f.probability).toBe(0.62);
    expect(f.judgeAdjPts).toBe(5);
    expect(f.reasons.map((c) => c.id)).toEqual(["SBIN-reason-0"]);
    expect(f.risks.map((c) => c.id)).toEqual(["SBIN-risk-0"]);
    expect(f.resolveOn).toBe("2027-01-07T00:00:00.000Z");
  });

  it("skips a stock with no price statistics instead of throwing", () => {
    expect(buildForecasts(["NODATA"], quant, new Map(), [], "2026-12-10T00:00:00.000Z")).toEqual([]);
  });
});

describe("event channel", () => {
  it("streams memos pushed while a stage runs, in order, then returns its value", async () => {
    const ch = channel();
    const work = (async () => {
      ch.push({ type: "stage", stage: "gather" });
      await Promise.resolve();
      ch.push({ type: "stage", stage: "guard" });
      return 42;
    })();
    const seen: StreamEvent[] = [];
    const gen = ch.during(work);
    let step = await gen.next();
    while (!step.done) {
      seen.push(step.value);
      step = await gen.next();
    }
    expect(seen.map((e) => (e.type === "stage" ? e.stage : e.type))).toEqual(["gather", "guard"]);
    expect(step.value).toBe(42);
  });

  it("passes a stage's error through after flushing queued events", async () => {
    const ch = channel();
    ch.push({ type: "stage", stage: "debate" });
    const gen = ch.during(Promise.reject(new Error("model down")));
    expect((await gen.next()).value).toEqual({ type: "stage", stage: "debate" });
    await expect(gen.next()).rejects.toThrow("model down");
  });
});

describe("beginner view", () => {
  const { valid } = checkCitations(["SBIN"], new Map([["SBIN", debate(5)]]), evidence);
  const [f] = buildForecasts(["SBIN"], quant, new Map([["SBIN", debate(5)]]), valid, "2026-12-10T00:00:00.000Z");
  const same = (s: string) => s;

  it("keeps bullets whose numbers are in the cited passage and drops invented ones", () => {
    const v = toBeginner(
      f,
      {
        verdict: "About 62 in 100.",
        why: [
          { text: "Investors pay about 11.72 rupees per rupee of profit.", claimId: "SBIN-reason-0" },
          { text: "Profit will triple to 300%.", claimId: "SBIN-reason-0" },
        ],
        risks: [{ text: "Made up risk.", claimId: "NOT-A-CLAIM" }],
        meansForYou: "Never put more than 15% in one stock.",
        tipNote: "",
      },
      evidence,
      same,
      "en",
    );
    expect(v.verdict).toBe("About 62 in 100.");
    expect(v.why).toHaveLength(1);
    expect(v.why[0].evidenceId).toBe("E2");
    expect(v.risks.map((r) => r.claimId)).toEqual(["SBIN-risk-0"]); // English falls back to the validated claim
    expect(v.meansForYou).toContain("15%");
  });

  it("replaces a verdict with a wrong chance by the code-written one", () => {
    const v = toBeginner(f, { verdict: "About 95 in 100!", why: [], risks: [], meansForYou: "", tipNote: "" }, evidence, same, "en");
    expect(v.verdict).toContain("about 62 in 100");
  });
});

describe("what-if candidate", () => {
  it("only uses a held-back, non-serious, economy-wide tip", () => {
    const base = { sessionId: "s", addedAt: "", body: "", claimedSource: "social" as const };
    expect(whatIfCandidate([{ ...base, id: "a", headline: "RBI may cut", status: "unverified", scopes: ["MACRO"] }])?.id).toBe("a");
    expect(whatIfCandidate([{ ...base, id: "b", headline: "Fraud", status: "unverified", serious: true, scopes: ["MACRO"] }])).toBeUndefined();
    expect(whatIfCandidate([{ ...base, id: "c", headline: "SBI up", status: "unverified", scopes: ["SBIN"] }])).toBeUndefined();
    expect(whatIfCandidate([{ ...base, id: "d", headline: "RBI hikes", status: "admitted", scopes: ["MACRO"] }])).toBeUndefined();
  });
});

describe("formatters", () => {
  it("formats percents, chances, plurals and long text", () => {
    expect(wholePct(0.623)).toBe("62%");
    expect(outOf100(0.623)).toBe(62);
    expect(signedPct(0.012)).toBe("+1.2%");
    expect(signedPct(-0.03)).toBe("-3.0%");
    expect(plural(1, "tip")).toBe("1 tip");
    expect(plural(3, "tip")).toBe("3 tips");
    expect(shorten("abcdef", 4)).toBe("abc…");
    expect(shorten("abc", 4)).toBe("abc");
  });
});
