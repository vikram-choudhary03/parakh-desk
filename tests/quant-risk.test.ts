import { describe, expect, it } from "vitest";
import { baseRate, estimate } from "@/lib/quant/baseRate";
import { backtestBrier } from "@/lib/quant/backtest";
import { buildPortfolio, LIMITS } from "@/lib/risk/portfolio";
import { runStress } from "@/lib/risk/stress";
import { checkCompliance, mentionsRisk } from "@/lib/compliance";
import { assignIds } from "@/lib/evidence/store";
import type { Forecast, QuantStats, Ticker } from "@/lib/types";
import { UNIVERSE } from "@/lib/data/universe";

// Deterministic pseudo-random generator for repeatable tests
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

function series(n: number, drift: number, vol: number, seed: number) {
  const r = rng(seed);
  let p = 100;
  const out: { date: string; close: number }[] = [];
  for (let i = 0; i < n; i++) {
    p *= 1 + drift + (r() - 0.5) * vol;
    out.push({ date: new Date(Date.UTC(2024, 0, 1) + i * 86400_000).toISOString().slice(0, 10), close: p });
  }
  return out;
}

describe("base rate", () => {
  it("always stays between 0.2 and 0.8", () => {
    for (let s = 1; s < 20; s++) {
      const b = baseRate(series(500, (s - 10) * 0.002, 0.03, s), series(500, 0, 0.02, s + 100)).baseRate;
      expect(b).toBeGreaterThanOrEqual(0.2);
      expect(b).toBeLessThanOrEqual(0.8);
    }
  });
  it("gives the known rate on a constructed series", () => {
    // Stock always grows faster than the index -> raw rate 1, shrunk toward 0.5
    const stock = Array.from({ length: 300 }, (_, i) => 100 * 1.002 ** i);
    const index = Array.from({ length: 300 }, (_, i) => 100 * 1.001 ** i);
    const r = estimate(stock, index);
    expect(r.rawRate).toBe(1);
    expect(r.baseRate).toBeGreaterThan(0.5);
    expect(r.baseRate).toBeLessThanOrEqual(0.8);
  });
  it("backtest Brier is close to a coin flip on random data", () => {
    const b = backtestBrier(series(520, 0, 0.03, 7), series(520, 0, 0.02, 8));
    expect(b.windows).toBeGreaterThan(10);
    expect(b.brier).toBeLessThan(0.3);
  });
});

const tickers: Ticker[] = ["HDFCBANK", "SBIN", "ICICIBANK", "TCS", "MARUTI", "ITC"];
const mkForecast = (t: Ticker, p: number): Forecast => ({
  ticker: t, horizonDays: 20, benchmark: "NIFTY 50", baseRate: 0.5, judgeAdjPts: 0, probability: p,
  thesis: "", reasons: [], risks: [], createdAt: "", resolveOn: "", startPrices: { stock: 1, index: 1 },
});
const mkQuant = (t: Ticker, vol: number, beta = 1): QuantStats => ({
  ticker: t, baseRate: 0.5, momentum20d: 0, vol, beta, correlation: 0.6, lastClose: 1, indexLastClose: 1, windows: 400,
});

describe("portfolio limits", () => {
  it("never breaks the stock, sector or cash limits under random inputs", () => {
    const r = rng(42);
    for (let trial = 0; trial < 200; trial++) {
      const fs = tickers.map((t) => mkForecast(t, 0.2 + r() * 0.6));
      const qs = tickers.map((t) => mkQuant(t, 0.08 + r() * 0.4));
      const ser = Object.fromEntries(tickers.map((t, i) => [t, series(300, 0, 0.03, trial * 10 + i)]));
      const p = buildPortfolio(fs, qs, ser);
      for (const pos of p.positions) expect(pos.weight).toBeLessThanOrEqual(LIMITS.stock + 1e-6);
      for (const w of Object.values(p.sectorWeights)) expect(w).toBeLessThanOrEqual(LIMITS.sector + 1e-6);
      expect(p.cash / p.capital).toBeGreaterThanOrEqual(LIMITS.minCash - 1e-4);
      expect(p.checks).toHaveLength(4);
      for (const c of p.checks) expect(c.rule && c.why).toBeTruthy();
    }
  });
  it("cuts back the bank sector when three banks are strong, and says so", () => {
    const fs = tickers.map((t) => mkForecast(t, UNIVERSE[t].sector === "Banks" ? 0.75 : 0.55));
    const qs = tickers.map((t) => mkQuant(t, 0.2));
    const ser = Object.fromEntries(tickers.map((t, i) => [t, series(300, 0.0005, 0.01, i)]));
    const p = buildPortfolio(fs, qs, ser);
    expect(p.sectorWeights.Banks).toBeLessThanOrEqual(LIMITS.sector + 1e-6);
    expect(p.checks[1].action).toMatch(/Banks cut back/);
  });
  it("puts nothing in stocks with no edge", () => {
    const p = buildPortfolio([mkForecast("TCS", 0.45)], [mkQuant("TCS", 0.2)], {});
    expect(p.positions[0].weight).toBe(0);
    expect(p.cash).toBe(p.capital);
  });
});

describe("stress tests", () => {
  it("has the right signs: market fall hurts, weak rupee helps IT, rate hike hurts banks", () => {
    const fs = [mkForecast("TCS", 0.7), mkForecast("SBIN", 0.7)];
    const qs = [mkQuant("TCS", 0.2, 0.8), mkQuant("SBIN", 0.2, 1.2)];
    const ser = { TCS: series(300, 0, 0.02, 1), SBIN: series(300, 0, 0.02, 2) };
    const p = buildPortfolio(fs, qs, ser);
    const s = runStress(p, qs, ser, [{ id: "f", sessionId: "s", addedAt: "", headline: "", body: "", claimedSource: "regulator", status: "admitted", eventType: "rate_hike" }]);
    const by = Object.fromEntries(s.map((x) => [x.scenario, x]));
    expect(by["NIFTY_-10"].pnlRupees).toBeLessThan(0);
    expect(by["INR_-5"].byTicker.find((b) => b.ticker === "TCS")!.pnlPct).toBeGreaterThan(0);
    expect(by["RBI_+50BPS"].byTicker.find((b) => b.ticker === "SBIN")!.pnlPct).toBeLessThan(0);
    expect(by["RBI_+50BPS"].eventInFeed).toBe(true);
    expect(by["VAR_95"].pnlRupees).toBeLessThanOrEqual(0);
  });
});

describe("compliance", () => {
  it("blocks promise and advice language in English, Hinglish and Hindi", () => {
    for (const t of ["Guaranteed returns of 20%", "This is a sure shot", "Buy now before it rallies", "pakka munafa milega", "इसमें पक्का मुनाफ़ा है", "You should buy SBIN today"]) {
      const r = checkCompliance(t);
      expect(r.ok, t).toBe(false);
    }
  });
  it("passes neutral educational text and cleans violations", () => {
    expect(checkCompliance("SBIN has a 58% chance to beat NIFTY 50 in 4 weeks; it could fall.").ok).toBe(true);
    expect(checkCompliance("guaranteed returns").cleaned).not.toMatch(/guarantee/i);
    expect(mentionsRisk("What could go wrong: bad loans could rise.")).toBe(true);
  });
});

describe("evidence IDs", () => {
  it("are stable across runs and new items get the next number", () => {
    const d = (p: string) => ({ ticker: "SBIN" as const, kind: "quote" as const, source: "x", url: "", fetchedAt: "", tier: "T1" as const, passages: [p], status: "admitted" as const, origin: "live" as const });
    const first = assignIds([d("a"), d("b")]);
    expect(first.map((e) => e.id)).toEqual(["E1", "E2"]);
    const second = assignIds([d("c"), d("b")], first);
    expect(second.map((e) => e.id)).toEqual(["E3", "E2"]);
  });
});
