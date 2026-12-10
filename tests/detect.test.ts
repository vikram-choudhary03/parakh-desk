import { describe, expect, it } from "vitest";
import { detectTicker } from "@/lib/client/detect";

describe("detectTicker", () => {
  it.each([
    ["URGENT: HDFC Bank fraud, CEO to resign Monday", "HDFCBANK"],
    ["hdfc going to crash, sell!!", "HDFCBANK"],
    ["SBI results tomorrow", "SBIN"],
    ["State Bank of India raises deposit rates", "SBIN"],
    ["Infy wins a big deal", "INFY"],
    ["RIL to demerge retail", "RELIANCE"],
    ["Bharti Airtel tariff hike", "BHARTIARTL"],
    ["Sun Pharma gets USFDA nod", "SUNPHARMA"],
    ["Maruti Suzuki sales up", "MARUTI"],
    ["ICICI bank Q3 numbers", "ICICIBANK"],
    ["TCS order book", "TCS"],
    ["ITC hotel demerger", "ITC"],
  ])("finds the stock in %j", (text, ticker) => {
    expect(detectTicker(text)).toBe(ticker);
  });

  it("understands Hindi company names", () => {
    expect(detectTicker("एसबीआई में बड़ा घोटाला")).toBe("SBIN");
    expect(detectTicker("मारुति की बिक्री बढ़ी")).toBe("MARUTI");
  });

  it("returns the stock named first when several appear", () => {
    expect(detectTicker("TCS beats Infosys this quarter")).toBe("TCS");
    expect(detectTicker("Infosys beats TCS this quarter")).toBe("INFY");
  });

  it("does not match short names inside other words", () => {
    // "itc" inside "switch", "sbi" inside "sbin…" style tokens, "tcs" inside "stcs"
    expect(detectTicker("Time to switch strategies")).toBeNull();
    expect(detectTicker("stcsx is not a stock here")).toBeNull();
  });

  it("returns null for a general market tip", () => {
    expect(detectTicker("RBI raises repo rate by 50 basis points")).toBeNull();
    expect(detectTicker("")).toBeNull();
  });
});
