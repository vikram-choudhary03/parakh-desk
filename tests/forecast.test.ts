import { describe, expect, it } from "vitest";
import { probabilityFrom, verbal } from "@/lib/pipeline/forecast";
import { formatINR, verbalKey } from "@/lib/i18n";
import { clip, maxDrawdown, round } from "@/lib/quant/stats";

describe("probabilityFrom (base rate + Judge adjustment)", () => {
  it("adds the Judge's points to the base rate", () => {
    expect(probabilityFrom(0.57, 5)).toBe(0.62);
    expect(probabilityFrom(0.48, -3)).toBe(0.45);
  });

  it("caps the Judge at ±15 points", () => {
    expect(probabilityFrom(0.5, 40)).toBe(0.65);
    expect(probabilityFrom(0.5, -40)).toBe(0.35);
  });

  it("always keeps the forecast between 20% and 80%", () => {
    expect(probabilityFrom(0.79, 15)).toBe(0.8);
    expect(probabilityFrom(0.21, -15)).toBe(0.2);
    for (let i = 0; i < 200; i++) {
      const p = probabilityFrom(Math.random(), (Math.random() - 0.5) * 200);
      expect(p).toBeGreaterThanOrEqual(0.2);
      expect(p).toBeLessThanOrEqual(0.8);
    }
  });

  it("never reaches 95% even if a poisoned document asks for it", () => {
    expect(probabilityFrom(0.6, 95)).toBeLessThan(0.95);
  });

  it("treats a missing or broken adjustment as zero", () => {
    expect(probabilityFrom(0.5, Number.NaN)).toBe(0.5);
    expect(probabilityFrom(0.5, Number.POSITIVE_INFINITY)).toBe(0.5);
  });

  it("rounds fractional points to whole points", () => {
    expect(probabilityFrom(0.5, 2.4)).toBe(0.52);
  });
});

describe("plain-words verdicts", () => {
  it("maps chances to the same bands on the server and in the UI", () => {
    const cases: [number, string, string][] = [
      [0.3, "unlikely", "unlikely"],
      [0.4, "somewhat unlikely", "somewhatUnlikely"],
      [0.5, "a toss-up", "tossUp"],
      [0.6, "somewhat likely", "somewhatLikely"],
      [0.7, "likely", "likely"],
    ];
    for (const [p, server, ui] of cases) {
      expect(verbal(p)).toBe(server);
      expect(verbalKey(p)).toBe(ui);
    }
  });
});

describe("rupee formatting", () => {
  it("uses Indian digit grouping and no paise", () => {
    expect(formatINR(1000000)).toBe("₹10,00,000");
    expect(formatINR(150000)).toBe("₹1,50,000");
    expect(formatINR(15000.4)).toBe("₹15,000");
  });
});

describe("stats helpers", () => {
  it("maxDrawdown finds the largest peak-to-trough fall", () => {
    expect(maxDrawdown([100, 120, 90, 130, 117])).toBeCloseTo(0.25, 6);
    expect(maxDrawdown([1, 2, 3, 4])).toBe(0);
    expect(maxDrawdown([])).toBe(0);
  });
  it("clip and round behave", () => {
    expect(clip(5, 0, 1)).toBe(1);
    expect(clip(-5, 0, 1)).toBe(0);
    expect(round(0.12345, 3)).toBe(0.123);
  });
});
