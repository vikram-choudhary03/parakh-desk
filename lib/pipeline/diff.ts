// "What changed and why" between two runs of the same session.
import type { EvidenceItem, FeedItem, Forecast, ForecastChange, RunResult } from "@/lib/types";
import { callAgent, type CallUsage } from "@/lib/llm";
import { getProfile } from "@/lib/agents/profiles.generated";
import { ChiefDiff } from "@/lib/schemas";
import { untrusted } from "@/lib/agents/prompt";

const pct = (x: number) => `${Math.round(x * 100)}%`;
const short = (s: string, n = 80) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export async function computeChanges(
  prev: RunResult | null,
  forecasts: Forecast[],
  feed: FeedItem[],
  evidence: EvidenceItem[],
  usage: (u: CallUsage) => void,
): Promise<ForecastChange[] | undefined> {
  if (!prev) return undefined;
  const prevFeedIds = new Set(prev.feed.map((f) => f.id));
  const newItems = feed.filter((f) => !prevFeedIds.has(f.id));
  const newAdmittedIds = new Set(newItems.filter((f) => f.status === "admitted").map((f) => f.evidenceId).filter(Boolean) as string[]);
  const prevEvidenceIds = new Set(prev.evidence.map((e) => e.id));
  const freshIds = new Set(evidence.filter((e) => !prevEvidenceIds.has(e.id)).map((e) => e.id));

  const changes: ForecastChange[] = [];
  for (const f of forecasts) {
    const before = prev.forecasts.find((p) => p.ticker === f.ticker);
    if (!before) continue;
    const affectedBy = newItems.filter((i) => (i.scopes ?? []).includes(f.ticker) || (i.scopes ?? []).includes("MACRO"));
    if (Math.abs(f.probability - before.probability) < 0.005) {
      const held = affectedBy.find((i) => i.status !== "admitted");
      changes.push(
        held
          ? { ticker: f.ticker, from: before.probability, to: f.probability, kind: "unchanged_held_back", because: `The tip “${short(held.headline)}” was ${held.status === "quarantined" ? "set aside" : "held back"}, so this forecast did not change.`, evidenceIds: [] }
          : { ticker: f.ticker, from: before.probability, to: f.probability, kind: "unchanged", because: "No new confirmed information for this stock.", evidenceIds: [] },
      );
      continue;
    }
    const cited = [...f.reasons, ...f.risks].map((c) => c.evidenceId).filter((id) => freshIds.has(id) || newAdmittedIds.has(id));
    const trigger = affectedBy.find((i) => i.status === "admitted");
    changes.push({
      ticker: f.ticker,
      from: before.probability,
      to: f.probability,
      kind: "changed",
      because: trigger
        ? `After the confirmed news “${short(trigger.headline)}”, the Judge moved this from ${pct(before.probability)} to ${pct(f.probability)}. ${f.thesis}`
        : `The Judge moved this from ${pct(before.probability)} to ${pct(f.probability)}. ${f.thesis}`,
      evidenceIds: [...new Set([...cited, ...(trigger?.evidenceId ? [trigger.evidenceId] : [])])],
    });
  }

  // Chief writes the plain note for changed stocks (one call; code template is the fallback).
  const changed = changes.filter((c) => c.kind === "changed");
  if (changed.length) {
    try {
      const input = `Write a one- or two-sentence plain note per stock on why its forecast changed. Mention the tip and cite evidence ids in square brackets.
New tips:
${newItems.filter((i) => i.status === "admitted").map((i) => untrusted(i.evidenceId ?? i.id, i.headline)).join("\n") || "(none)"}
Changes:
${changed.map((c) => { const f = forecasts.find((x) => x.ticker === c.ticker)!; return `${c.ticker}: ${pct(c.from)} → ${pct(c.to)}. Judge thesis: ${f.thesis} Reasons: ${f.reasons.map((r) => `${r.text} [${r.evidenceId}]`).join(" ")}`; }).join("\n")}`;
      const { data, usage: u } = await callAgent({ profile: getProfile("chief"), schema: ChiefDiff, input });
      usage(u);
      for (const n of data.notes) {
        const c = changed.find((x) => x.ticker === n.ticker.toUpperCase());
        if (c && n.because.trim()) c.because = n.because.trim();
      }
    } catch {
      /* keep code template */
    }
  }
  return changes;
}
