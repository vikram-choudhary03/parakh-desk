import { describe, expect, it } from "vitest";
import { checkCompliance, DISCLAIMER_EN, DISCLAIMER_HI, mentionsRisk } from "@/lib/compliance";

describe("checkCompliance", () => {
  it.each([
    ["Guaranteed returns of 20% this month", "guaranteed returns"],
    ["This is a sure-shot trade", "sure shot"],
    ["A risk-free way to grow money", "risk-free"],
    ["You can't lose with this one", "can't lose"],
    ["You should buy HDFC Bank before results", "personal advice"],
    ["Sell it now before Monday", "buy/sell call"],
    ["Analysts call it a strong buy", "buy/sell rating"],
    ["SBI will definitely double by Diwali", "certain prediction"],
    ["Promised returns for every investor", "promised returns"],
    ["The next multibagger in auto", "multibagger"],
    ["Double your money in a year", "double your money"],
    ["Pakka munafa is coming", "pakka munafa"],
    ["इसमें पक्का मुनाफ़ा है", "पक्का मुनाफ़ा"],
    ["अभी खरीदें, कल देर हो जाएगी", "अभी खरीदें"],
  ])("flags %j as %s", (text, label) => {
    const r = checkCompliance(text);
    expect(r.ok).toBe(false);
    expect(r.violations).toContain(label);
  });

  it("rewrites the banned phrase so the cleaned text passes a second check", () => {
    const r = checkCompliance("You should buy SBI now. Guaranteed returns, risk-free, sure shot.");
    expect(r.ok).toBe(false);
    expect(checkCompliance(r.cleaned).ok).toBe(true);
    expect(r.cleaned.toLowerCase()).not.toMatch(/guarantee|risk-free|sure shot/);
  });

  it("passes neutral educational text unchanged", () => {
    const text = "The desk puts SBI at about 60 in 100 to do better than the NIFTY 50. Prices can fall.";
    const r = checkCompliance(text);
    expect(r).toEqual({ ok: true, violations: [], cleaned: text });
  });

  it("is safe to call repeatedly (no regex state leaks between calls)", () => {
    for (let i = 0; i < 3; i++) expect(checkCompliance("strong buy").ok).toBe(false);
  });

  it("handles empty input", () => {
    expect(checkCompliance("").ok).toBe(true);
  });

  it("the disclaimers themselves pass and mention risk", () => {
    expect(checkCompliance(DISCLAIMER_EN).ok).toBe(true);
    expect(checkCompliance(DISCLAIMER_HI).ok).toBe(true);
    expect(mentionsRisk(DISCLAIMER_EN)).toBe(true);
  });
});

describe("mentionsRisk", () => {
  it("recognises risk wording in English and Hindi", () => {
    expect(mentionsRisk("What could go wrong: bad loans may rise.")).toBe(true);
    expect(mentionsRisk("The price could fall after results.")).toBe(true);
    expect(mentionsRisk("इसमें जोखिम है।")).toBe(true);
  });
  it("returns false when no risk is mentioned", () => {
    expect(mentionsRisk("Profit grew last quarter.")).toBe(false);
  });
});
