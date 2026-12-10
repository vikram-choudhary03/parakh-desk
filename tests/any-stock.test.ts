// Any NSE-listed company: parsing NSE's list, names, sectors, search and spotting a company in a tip.
import { describe, expect, it } from "vitest";
import { parseEquityList, sectorLabel } from "@/lib/data/listed";
import { basicInfo, cleanCompanyName, registerStocks, stockInfo, stockName } from "@/lib/data/universe";
import { searchStocks, type StockRow } from "@/lib/client/stocks";
import { detectTicker } from "@/lib/client/detect";
import saved from "@/lib/data/nse-listed.json";
import { TICKER_RE } from "@/lib/types";

const rows = (saved as unknown as { rows: StockRow[] }).rows.map(([s, n]): StockRow => [s, cleanCompanyName(n)]);

describe("NSE company list", () => {
  it("parses NSE's CSV and keeps only equity series", () => {
    const csv = [
      "SYMBOL,NAME OF COMPANY, SERIES, DATE OF LISTING, PAID UP VALUE, MARKET LOT, ISIN NUMBER, FACE VALUE",
      "SUZLON,Suzlon Energy Limited,EQ,08-OCT-2005,2,1,INE040H01021,2",
      "M&M,Mahindra & Mahindra Limited,EQ,01-JAN-1990,5,1,INE101A01026,5",
      "XYZDEBT,Some Bond Limited,N1,01-JAN-2020,1000,1,INE000000000,1000",
      "",
    ].join("\n");
    expect(parseEquityList(csv)).toEqual([
      ["SUZLON", "Suzlon Energy Limited"],
      ["M&M", "Mahindra & Mahindra Limited"],
    ]);
  });

  it("ships a saved copy with well over 2,000 companies", () => {
    expect(rows.length).toBeGreaterThan(2000);
    for (const sym of ["ETERNAL", "TMPV", "SUZLON", "M&M", "BAJAJ-AUTO", "SBIN"]) {
      expect(rows.some((r) => r[0] === sym)).toBe(true);
    }
  });

  it("every saved symbol passes the request check", () => {
    expect(rows.filter((r) => !TICKER_RE.test(r[0]))).toEqual([]);
  });
});

describe("company names and sectors", () => {
  it("cleans legal suffixes and shouting", () => {
    expect(cleanCompanyName("Tata Motors Passenger Vehicles Limited")).toBe("Tata Motors Passenger Vehicles");
    expect(cleanCompanyName("ETERNAL LIMITED")).toBe("Eternal");
    expect(cleanCompanyName("Larsen & Toubro Ltd.")).toBe("Larsen & Toubro");
  });

  it("maps Yahoo sectors to short labels a beginner can read", () => {
    expect(sectorLabel("Financial Services", "Banks - Regional")).toBe("Banks");
    expect(sectorLabel("Consumer Cyclical", "Auto Manufacturers")).toBe("Auto");
    expect(sectorLabel("Technology", "Information Technology Services")).toBe("IT");
    expect(sectorLabel("Healthcare", "Drug Manufacturers - Specialty & Generic")).toBe("Pharma");
    expect(sectorLabel("Consumer Cyclical", "Internet Retail")).toBe("Internet Retail");
    expect(sectorLabel(undefined, undefined)).toBe("Other");
  });

  it("never throws for an unknown symbol, and shows registered names", () => {
    expect(stockInfo("NOTREAL").name).toBe("NOTREAL");
    registerStocks([{ ...basicInfo("SUZLON", "Suzlon Energy Limited"), sector: "Industrials" }]);
    expect(stockName("SUZLON", "hi")).toBe("Suzlon Energy"); // English name when no Hindi name exists
    expect(stockInfo("SUZLON").yahoo).toBe("SUZLON.NS");
  });
});

describe("searchStocks", () => {
  it("finds companies by name, symbol or brand", () => {
    expect(searchStocks(rows, "zomato")[0][0]).toBe("ETERNAL");
    expect(searchStocks(rows, "SUZLON")[0][0]).toBe("SUZLON");
    expect(searchStocks(rows, "tata motors").map((r) => r[0])).toEqual(expect.arrayContaining(["TMPV", "TMCV"]));
    expect(searchStocks(rows, "Tata").length).toBe(8); // many Tata companies: the list is capped
  });

  it("returns nothing for empty input, symbols-only noise or foreign companies", () => {
    expect(searchStocks(rows, "")).toEqual([]);
    expect(searchStocks(rows, "   ")).toEqual([]);
    expect(searchStocks(rows, "!!!")).toEqual([]);
    expect(searchStocks(rows, "Apple Inc")).toEqual([]);
    expect(searchStocks(rows, "qwertyuiop")).toEqual([]);
  });
});

describe("detectTicker with the full NSE list", () => {
  it.each([
    ["Zomato will double by March, buy now", "ETERNAL"],
    ["Suzlon Energy order win, 50% upside", "SUZLON"],
    ["suzlon going to the moon", "SUZLON"],
    ["Tata Motors Passenger Vehicles to cut prices", "TMPV"],
    ["Big news on BAJAJ-AUTO exports", "BAJAJ-AUTO"],
    ["L&T bags a mega order", "LT"],
  ])("finds the company in %j", (text, ticker) => {
    expect(detectTicker(text, rows)).toBe(ticker);
  });

  it.each([
    "",
    "   ",
    "STAR PICK!!! TAKE THIS TRADE NOW, DEEP VALUE, OIL AND GLOBAL RETAIL",
    "RBI raises the repo rate by 50 basis points",
    "Apple and Tesla shares fall in New York",
    "asdf qwer zxcv",
    "🚀🚀🚀 100x guaranteed",
  ])("does not invent a stock for %j", (text) => {
    expect(detectTicker(text, rows)).toBeNull();
  });
});

describe("verifier search words", () => {
  it("keeps Hindi words from a Hindi tip and drops filler words", async () => {
    const { keywords } = await import("@/lib/guard/verify");
    const kw = keywords("एसबीआई में बड़ा घोटाला, CEO इस्तीफ़ा देंगे");
    expect(kw).toEqual(expect.arrayContaining(["एसबीआई", "घोटाला", "ceo"]));
    expect(kw).not.toContain("में");
  });

  it("still works for English tips", async () => {
    const { keywords } = await import("@/lib/guard/verify");
    expect(keywords("HDFC Bank fraud, the CEO to resign")).toEqual(["hdfc", "bank", "fraud", "ceo", "resign"]);
  });
});
