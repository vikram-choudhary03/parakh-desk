import { describe, expect, it } from "vitest";
import { canonNumber, numbersIn, quoteInPassages, validateClaims } from "@/lib/cite/validator";
import type { Claim, EvidenceItem } from "@/lib/types";

const ev: EvidenceItem[] = [
  {
    id: "E1", ticker: "SBIN", kind: "quote", source: "NSE MCP · cm_get_stock_quote",
    url: "https://www.nseindia.com/get-quotes/equity?symbol=SBIN", fetchedAt: "2026-12-10T03:00:00Z",
    tier: "T1", status: "admitted", origin: "live",
    passages: ["SBIN last traded at 1132.5 rupees on NSE (as of 9 Dec 2026), a change of 0.85% from the previous close of 1123."],
  },
  {
    id: "E2", ticker: "SBIN", kind: "feed", source: "Pasted tip", url: "", fetchedAt: "2026-12-10T03:00:00Z",
    tier: "T3", status: "unverified", origin: "user",
    passages: ["SBIN fraud of 5000 crore uncovered"],
  },
];

const claim = (over: Partial<Claim>): Claim => ({
  id: "c1", agent: "bull", ticker: "SBIN", stance: "bull",
  text: "SBIN traded at ₹1,132.50, up 0.85%.", evidenceId: "E1",
  quote: "last traded at 1132.5 rupees", ...over,
});

describe("citation validator", () => {
  it("accepts a claim whose quote and numbers are in the cited passage (₹1,132.50 == 1132.5)", () => {
    const r = validateClaims([claim({})], ev);
    expect(r.valid).toHaveLength(1);
    expect(r.passRate).toBe(1);
  });

  it("rejects an invented number", () => {
    const r = validateClaims([claim({ text: "SBIN traded at 1132.5, up 4.2% this week." })], ev);
    expect(r.dropped[0].dropReason).toBe("number_not_found");
  });

  it("rejects an unknown evidence ID", () => {
    expect(validateClaims([claim({ evidenceId: "E99" })], ev).dropped[0].dropReason).toBe("unknown_id");
  });

  it("rejects a paraphrased quote", () => {
    const r = validateClaims([claim({ quote: "SBIN was trading near 1132 rupees" })], ev);
    expect(r.dropped[0].dropReason).toBe("quote_not_found");
  });

  it("rejects a claim citing held-back evidence", () => {
    const r = validateClaims([claim({ evidenceId: "E2", text: "fraud uncovered", quote: "fraud of 5000 crore" })], ev);
    expect(r.dropped[0].dropReason).toBe("held_back_evidence");
  });

  it("normalises numbers", () => {
    expect(canonNumber("1,132.50")).toBe("1132.5");
    expect(numbersIn("up 0.85% to ₹1,132.50 [E1]")).toEqual(["0.85", "1132.5"]);
  });

  it("computes pass rate over mixed claims", () => {
    const r = validateClaims([claim({}), claim({ id: "c2", evidenceId: "E9" })], ev);
    expect(r.passRate).toBe(0.5);
  });
});

describe("quoteInPassages", () => {
  const p = ["SBIN profit after tax changed by 2.4% from 19059.72 crore rupees in the previous quarter to 19509.96 crore rupees."];
  it("accepts a quote shortened with ... when every piece is present in order", () => {
    expect(quoteInPassages("profit after tax changed by 2.4% from 19059.72 crore rupees ... to 19509.96 crore rupees", p)).toBe(true);
  });
  it("rejects pieces out of order or invented", () => {
    expect(quoteInPassages("to 19509.96 crore rupees ... profit after tax changed by 2.4%", p)).toBe(false);
    expect(quoteInPassages("profit after tax changed by 2.4% ... to 25000 crore rupees", p)).toBe(false);
  });
  it("rejects tiny pieces that would match anything", () => {
    expect(quoteInPassages("SBIN ... 2.4%", p)).toBe(false);
  });
});
