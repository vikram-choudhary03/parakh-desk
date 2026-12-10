// Google News RSS (free, no key). Returns headlines with the real outlet domain
// taken from each item's <source url>, so trust tiers use the outlet, not Google.

import { XMLParser } from "fast-xml-parser";
import { cached, withTimeout } from "./cache";

export interface NewsHit {
  title: string;
  url: string;
  domain: string;
  publishedAt: string;
  snippet: string;
}

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" });

function domainOf(u: string | undefined): string {
  if (!u) return "";
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function stripHtml(s: string): string {
  return s.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

type RssItem = {
  title?: string;
  link?: string;
  pubDate?: string;
  description?: string;
  source?: string | { "#text"?: string; "@_url"?: string };
};

export function newsSearchUrl(query: string): string {
  return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;
}

/** An RSS date as ISO text, or "" if it is missing or not a real date (one bad item must not drop the rest). */
export function isoOrEmpty(date: string | undefined): string {
  if (!date) return "";
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

let queue: Promise<unknown> = Promise.resolve();
/** Runs Google News requests one after another, 250 ms apart. */
function oneAtATime<T>(fn: () => Promise<T>): Promise<T> {
  const p = queue.then(fn, fn);
  queue = p.catch(() => undefined).then(() => new Promise((r) => setTimeout(r, 250)));
  return p;
}

export function searchNews(query: string, limit = 8): Promise<NewsHit[]> {
  return cached(`news:${query}:${limit}`, async () => {
    // Google News refuses bursts from cloud servers: send one search at a time,
    // and try once more after a short pause before giving up.
    const get = () =>
      oneAtATime(async () => {
        const r = await withTimeout(fetch(newsSearchUrl(query), { headers: { "User-Agent": "Mozilla/5.0" } }), 8000, "Google News");
        if (!r.ok) throw new Error(`Google News HTTP ${r.status}`);
        return r;
      });
    const res = await get().catch(async (e) => {
      console.warn(`[news] retrying "${query}": ${(e as Error).message}`);
      await new Promise((r) => setTimeout(r, 1500));
      return get();
    });
    const xml = await res.text(); // get() already rejected any non-OK reply
    const doc = parser.parse(xml) as { rss?: { channel?: { item?: RssItem | RssItem[] } } };
    const raw = doc.rss?.channel?.item;
    const items = Array.isArray(raw) ? raw : raw ? [raw] : [];
    return items.slice(0, limit).map((it) => {
      const src = typeof it.source === "object" ? it.source : undefined;
      const outlet = typeof it.source === "string" ? it.source : src?.["#text"] ?? "";
      let title = String(it.title ?? "");
      if (outlet && title.endsWith(` - ${outlet}`)) title = title.slice(0, -(outlet.length + 3));
      return {
        title: title.trim(),
        url: String(it.link ?? ""),
        domain: domainOf(src?.["@_url"]) || outlet,
        publishedAt: isoOrEmpty(it.pubDate),
        snippet: stripHtml(String(it.description ?? "")).slice(0, 300),
      };
    });
  });
}
