import { describe, expect, it } from "vitest";
import { findTerms, GLOSSARY, type TermId } from "@/lib/glossary";

describe("glossary content", () => {
  const entries = Object.entries(GLOSSARY) as [TermId, (typeof GLOSSARY)[TermId]][];

  it("has a title and a plain meaning in both English and Hindi for every term", () => {
    for (const [id, e] of entries) {
      expect(e.title.en.trim(), `${id} title.en`).not.toBe("");
      expect(e.title.hi.trim(), `${id} title.hi`).not.toBe("");
      expect(e.meaning.en.trim().length, `${id} meaning.en`).toBeGreaterThan(20);
      expect(e.meaning.hi.trim().length, `${id} meaning.hi`).toBeGreaterThan(10);
      expect(e.match.en.length, `${id} match.en`).toBeGreaterThan(0);
    }
  });

  it("writes Hindi meanings in Devanagari", () => {
    for (const [id, e] of entries) expect(e.meaning.hi, id).toMatch(/[ऀ-ॿ]/);
  });

  it("never uses advice words in a meaning", () => {
    for (const [id, e] of entries) expect(e.meaning.en, id).not.toMatch(/\b(you should buy|guaranteed|sure shot)\b/i);
  });
});

describe("findTerms", () => {
  it("finds NIFTY 50 and P/E in an English sentence, in reading order", () => {
    const text = "SBI did better than the NIFTY 50 and trades at a P/E ratio of 11.7.";
    const hits = findTerms(text, "en");
    const ids = hits.map((h) => h.id);
    expect(ids).toContain("nifty");
    expect(ids).toContain("pe");
    expect(hits.map((h) => h.start)).toEqual([...hits.map((h) => h.start)].sort((a, b) => a - b));
    const nifty = hits.find((h) => h.id === "nifty")!;
    expect(text.slice(nifty.start, nifty.end)).toBe("NIFTY 50");
  });

  it("does not match a term inside a longer word", () => {
    expect(findTerms("Sorted in alphabetical order", "en").map((h) => h.id)).not.toContain("beta");
  });

  it("returns each term once and hits never overlap", () => {
    const hits = findTerms("NIFTY 50 rose; the NIFTY 50 is an index of NIFTY stocks.", "en");
    expect(hits.filter((h) => h.id === "nifty")).toHaveLength(1);
    for (let i = 1; i < hits.length; i++) expect(hits[i].start).toBeGreaterThanOrEqual(hits[i - 1].end);
  });

  it("can be limited to some terms", () => {
    const hits = findTerms("The NIFTY 50 and the repo rate", "en", ["repo"]);
    expect(hits.map((h) => h.id)).toEqual(["repo"]);
  });

  it("matches Hindi text and English terms inside Hindi text", () => {
    const ids = findTerms("SBI ने NIFTY 50 से बेहतर किया।", "hi").map((h) => h.id);
    expect(ids).toContain("nifty");
  });

  it("returns nothing for text without market words", () => {
    expect(findTerms("Hello there", "en")).toEqual([]);
  });
});
