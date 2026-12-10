import { createHash } from "node:crypto";
import type { EvidenceItem } from "@/lib/types";

/** Identity of an evidence item: the same source and passage for a different stock is a different item. */
export function evidenceKey(item: Pick<EvidenceItem, "ticker" | "source" | "passages">): string {
  return createHash("sha1")
    .update(`${item.ticker}\n${item.source}\n${item.passages[0] ?? ""}`)
    .digest("hex")
    .slice(0, 16);
}

/** Give every item a stable ID (E1..En). Items already in `existing` (same source and
 * first passage) keep their ID; new items get the next free number. */
export function assignIds(
  items: Omit<EvidenceItem, "id">[],
  existing: EvidenceItem[] = [],
): EvidenceItem[] {
  const byKey = new Map(existing.map((e) => [evidenceKey(e), e.id]));
  let next = existing.reduce((m, e) => Math.max(m, Number(e.id.replace(/^E/, "")) || 0), 0) + 1;
  const seen = new Set<string>();
  const out: EvidenceItem[] = [];
  for (const item of items) {
    const k = evidenceKey(item);
    if (seen.has(k)) continue; // drop exact duplicates
    seen.add(k);
    let id = byKey.get(k);
    if (!id) {
      id = `E${next++}`;
      byKey.set(k, id);
    }
    out.push({ ...item, id });
  }
  return out;
}

/** Cap a passage at 600 characters at a word boundary. */
export function clip600(s: string): string {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= 600) return t;
  const cut = t.slice(0, 597);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 400 ? cut.lastIndexOf(" ") : 597)}…`;
}
