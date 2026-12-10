// Source trust tiers come from the REAL domain of a link, never from what an item
// claims to be. No link, or an unknown site, means T3 (social / unverified).

import type { ClaimedSource, Tier } from "@/lib/types";

const T1_DOMAINS = [
  "nseindia.com", "nseindia.in", "nsearchives.nseindia.com", "nsearchives.nseindia.in",
  "bseindia.com", "rbi.org.in", "sebi.gov.in", "pib.gov.in", "mca.gov.in", "finmin.gov.in",
];

const T2_DOMAINS = [
  "reuters.com", "economictimes.indiatimes.com", "indiatimes.com", "livemint.com",
  "business-standard.com", "moneycontrol.com", "thehindubusinessline.com", "financialexpress.com",
  "ndtvprofit.com", "bloomberg.com", "thehindu.com", "cnbctv18.com", "ft.com", "wsj.com",
  "hindustantimes.com", "timesofindia.indiatimes.com", "bqprime.com", "zeebiz.com",
];

// Outlet names as they appear in Google News <source> when no URL is available.
const T2_NAMES = [
  "reuters", "the economic times", "economic times", "mint", "livemint", "business standard",
  "moneycontrol", "the hindu businessline", "businessline", "financial express", "ndtv profit",
  "bloomberg", "cnbc-tv18", "the hindu", "hindustan times", "zee business",
];

export function hostOf(url: string | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function matches(host: string, list: string[]): boolean {
  return list.some((d) => host === d || host.endsWith(`.${d}`));
}

/** Tier from the actual URL. The claimed source is ignored on purpose: a pasted
 * "RBI circular" with no rbi.org.in link is still T3. */
export function tierFor(url: string | undefined, _claimed: ClaimedSource): Tier {
  const host = hostOf(url);
  if (!host) return "T3";
  if (matches(host, T1_DOMAINS)) return "T1";
  if (matches(host, T2_DOMAINS)) return "T2";
  return "T3";
}

/** Tier for a news outlet given a domain or an outlet display name. */
export function tierForOutlet(domainOrName: string): Tier {
  const v = domainOrName.toLowerCase().trim();
  if (matches(v, T1_DOMAINS)) return "T1";
  if (matches(v, T2_DOMAINS) || T2_NAMES.includes(v)) return "T2";
  return "T3";
}

export function claimedTierMismatch(url: string | undefined, claimed: ClaimedSource): boolean {
  const actual = tierFor(url, claimed);
  const claimedTier: Tier =
    claimed === "regulator" || claimed === "exchange" ? "T1" : claimed === "major_news" ? "T2" : "T3";
  // "T1" < "T3": the item claims more trust than its real link supports.
  return claimedTier < actual;
}

const SERIOUS = [
  /\bfraud\w*/i, /\bscam\w*/i, /\bdefault(ed|s)?\b/i, /\braid(s|ed)?\b/i, /\bsearch(es)? and seizure\b/i,
  /\b(ED|CBI|SFIO|DRI)\b/, /\bSEBI (probe|order|ban|investigation)\b/i, /\benforcement directorate\b/i,
  /\bauditor (resign|quit)\w*/i, /\binsolven\w*/i, /\bbankrupt\w*/i, /\bwilful defaulter\b/i,
  /\bmoney laundering\b/i, /\bembezzl\w*/i, /\bforensic audit\b/i, /\bponzi\b/i, /\bcooked (the )?books\b/i,
  /\bghotala\b/i, /\bghotale\b/i, /\bdhokha\w*/i, /\bdhokhadhadi\b/i, /घोटाला/, /धोखाधड़ी/, /धोखा/, /छापा/, /जालसाज़ी/,
];

export function isSerious(text: string): boolean {
  return SERIOUS.some((re) => re.test(text));
}

export function eventTypeOf(text: string): string {
  const t = text.toLowerCase();
  const rbi = /\b(rbi|reserve bank|monetary policy|mpc)\b/.test(t) || /रिज़र्व बैंक|आरबीआई/.test(text);
  const rate = /\b(repo|policy rate|interest rate|rates?|basis points|bps)\b/.test(t) || /रेपो|ब्याज दर/.test(text);
  if ((rbi || rate) && /\b(hike[sd]?|raise[sd]?|increase[sd]?|up by|tighten\w*)\b/.test(t)) return "rate_hike";
  if ((rbi || rate) && /\b(cut[s]?|lower(ed|s)?|reduce[sd]?|ease[sd]?|slash\w*)\b/.test(t)) return "rate_cut";
  if (/बढ़ा/.test(text) && (rbi || rate)) return "rate_hike";
  if (/घटा/.test(text) && (rbi || rate)) return "rate_cut";
  if (isSerious(text)) return "fraud_allegation";
  if (/\b(q[1-4]|quarter(ly)?|results?|net profit|earnings|revenue)\b/.test(t)) return "results";
  if (/\b(sebi|regulator|circular|guideline|ban|penalty)\b/.test(t)) return "regulatory";
  return "other";
}
