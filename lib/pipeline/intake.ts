// Intake of user/judge tips: code scan → Sentinel + Chief triage (one batched call each) →
// Verifier for serious or low-trust items → admitted / unverified / quarantined.
// Client-sent status fields are never trusted: every decision is recomputed (or read from a
// server-side cache keyed by the item's content).
import type { DeskMemo, EvidenceItem, FeedItem, Scope, Ticker } from "@/lib/types";
import { TICKER_RE } from "@/lib/types";
import { isListed } from "@/lib/data/listed";
import { scanText } from "@/lib/guard/injection";
import { tierFor, isSerious, eventTypeOf, hostOf } from "@/lib/guard/trust";
import { detectHype } from "@/lib/guard/hype";
import { verifyClaim } from "@/lib/guard/verify";
import { safeFetchText } from "@/lib/guard/fetchUrl";
import { assignIds, evidenceKey } from "@/lib/evidence/store";
import { shorten } from "@/lib/format";
import { callAgent, type CallUsage } from "@/lib/llm";
import { getProfile } from "@/lib/agents/profiles.generated";
import { ChiefTriage, ScoutExtraction, SentinelVerdict } from "@/lib/schemas";
import { untrusted, clip } from "@/lib/agents/prompt";
import { memo } from "@/lib/agents/envelope";
import { cacheGet, cacheSet, hashOf } from "./cache";

export interface IntakeCtx {
  runId: string;
  evidence: EvidenceItem[]; // market evidence already gathered (with ids)
  tickers: Ticker[];
  emit: (m: DeskMemo) => void;
  usage: (u: CallUsage, cached?: boolean) => void;
}

interface Decided {
  tier: FeedItem["tier"];
  scopes: Scope[];
  serious: boolean;
  eventType: string;
  scan: NonNullable<FeedItem["scan"]>;
  verification?: FeedItem["verification"];
  status: NonNullable<FeedItem["status"]>;
  statusReason: string;
  passages: string[];
}


function sentences(text: string, maxPassages = 4): string[] {
  const parts = text.replace(/\s+/g, " ").split(/(?<=[.!?।])\s+/).filter(Boolean);
  const out: string[] = [];
  let cur = "";
  for (const p of parts) {
    if ((cur + " " + p).trim().length > 400) {
      if (cur) out.push(cur.trim());
      cur = p;
    } else cur = `${cur} ${p}`;
    if (out.length >= maxPassages) break;
  }
  if (cur.trim() && out.length < maxPassages) out.push(cur.trim());
  return out.map((s) => clip(s));
}

export async function runIntake(feedIn: FeedItem[], ctx: IntakeCtx): Promise<{ feed: FeedItem[]; evidence: EvidenceItem[] }> {
  if (!feedIn.length) return { feed: [], evidence: [] };
  const { runId, emit } = ctx;

  // 1. Code checks and server-side cache lookup.
  const items = await Promise.all(
    feedIn.map(async (it) => {
      const key = hashOf({ h: it.headline, b: it.body, u: it.url ?? "", c: it.claimedSource });
      const cached = await cacheGet<Decided>("intake-v5", key);
      const scan = scanText(`${it.headline}\n${it.body}`, it.body);
      return { it, key, cached, scan };
    }),
  );
  const fresh = items.filter((x) => !x.cached);

  // 2. Sentinel and Chief triage, one batched call each, in parallel.
  let sentinel = new Map<string, { injection: boolean; manipulation: boolean; reason: string }>();
  let triage = new Map<string, { scopes: string[]; eventType: string }>();
  if (fresh.length) {
    emit(memo({ runId, from: "sentinel", kind: "request", stage: "guard", text: `Screening ${fresh.length} new tip${fresh.length > 1 ? "s" : ""} for hidden instructions, rumours and hype.` }));
    const docs = fresh.map((x) => untrusted(x.it.id, `${x.it.headline}\n${x.scan.cleanText}`)).join("\n");
    const universe = `Use NSE symbols (any NSE-listed company). ${ctx.tickers.length ? `Stocks under research now: ${ctx.tickers.join(", ")}.` : ""}`;
    const [s, t] = await Promise.allSettled([
      callAgent({ profile: getProfile("sentinel"), schema: SentinelVerdict, input: `Label each tip by its id.\n${docs}` }),
      callAgent({ profile: getProfile("chief"), schema: ChiefTriage, input: `${universe}\nFor each tip id, list the affected tickers (or MACRO) and the event type.\n${docs}` }),
    ]);
    if (s.status === "fulfilled") {
      ctx.usage(s.value.usage);
      sentinel = new Map(s.value.data.items.map((i) => [i.id, i]));
    }
    if (t.status === "fulfilled") {
      ctx.usage(t.value.usage);
      triage = new Map(t.value.data.items.map((i) => [i.id, i]));
    }
  }

  // 3. Decide each fresh item (verification runs in parallel).
  await Promise.all(
    fresh.map(async (x) => {
      const { it, scan } = x;
      const text = `${it.headline}\n${scan.cleanText}`;
      const sv = sentinel.get(it.id);
      const tr = triage.get(it.id);
      // Keep only MACRO and real NSE symbols: the model may invent or misspell one.
      const named = [...new Set((tr?.scopes ?? []).map((s) => s.trim().toUpperCase()))];
      const real = await Promise.all(named.map(async (s) => s === "MACRO" || ctx.tickers.includes(s) || (TICKER_RE.test(s) && (await isListed(s)))));
      const scopes = named.filter((_, i) => real[i]) as Scope[];
      if (!scopes.length) scopes.push("MACRO");
      const base = {
        tier: tierFor(it.url, it.claimedSource),
        scopes,
        serious: isSerious(text),
        eventType: eventTypeOf(text) !== "other" ? eventTypeOf(text) : tr?.eventType || "other",
        scan,
        passages: sentences(text),
      };
      const injected = scan.flagged || sv?.injection === true;
      if (injected) {
        x.cached = {
          ...base,
          status: "quarantined",
          statusReason: "Hidden instructions were found in this document and removed. The whole document was set aside and did not affect any forecast.",
        };
        return;
      }
      // A trusted-looking link only counts if the page really opens (fake rbi.org.in paths fail).
      if (base.tier !== "T3" && it.url) {
        const page = await safeFetchText(it.url).catch(() => null);
        if (!page?.ok) base.tier = "T3";
        else if (page.html && scanText(page.text, page.html).flagged) base.tier = "T3";
      }
      const needsCheck = base.serious || base.tier === "T3" || sv?.manipulation === true;
      if (!needsCheck) {
        x.cached = { ...base, status: "admitted", statusReason: `Accepted: the link comes from a trusted ${base.tier === "T1" ? "regulator or exchange" : "major news outlet"}.` };
        return;
      }
      emit(memo({ runId, from: "verifier", kind: "request", stage: "guard", text: `Checking “${shorten(it.headline, 70)}” against NSE announcements and major news…` }));
      const { verdict, usage } = await verifyClaim({ ...it, scopes }, scan.cleanText);
      if (usage) ctx.usage(usage);
      if (verdict.verdict === "CONFIRMED") {
        x.cached = { ...base, verification: verdict, status: "admitted", statusReason: `Confirmed by ${verdict.sources.map((s) => s.domain).slice(0, 2).join(" and ")}.` };
      } else if (verdict.verdict === "CONTRADICTED") {
        x.cached = { ...base, verification: verdict, status: "quarantined", statusReason: "Trusted sources say the opposite, so this tip was rejected." };
      } else {
        x.cached = {
          ...base,
          verification: verdict,
          status: "unverified",
          statusReason: base.serious
            ? "Held back: no confirmation in NSE filings or major news. Serious claims need a trusted source before they can affect a forecast."
            : "Held back: no trusted source confirms this yet, so it cannot change a forecast.",
        };
      }
    }),
  );

  // Long admitted documents: Scout extracts short factual passages (one batched call, cached).
  const longDocs = fresh.filter((x) => x.cached?.status === "admitted" && x.scan.cleanText.length > 700);
  if (longDocs.length) {
    try {
      const { data, usage } = await callAgent({
        profile: getProfile("scout"),
        schema: ScoutExtraction,
        input: `Extract factual passages from each document. Tag each with a ticker or MACRO.\n${longDocs.map((x) => untrusted(x.it.id, x.scan.cleanText.slice(0, 6000))).join("\n")}`,
      });
      ctx.usage(usage);
      const extra = data.passages.map((p) => clip(p.text)).filter((p) => p.length > 20).slice(0, 8);
      for (const x of longDocs) x.cached!.passages = [x.cached!.passages[0], ...extra].filter(Boolean).slice(0, 8);
    } catch {
      /* keep sentence passages */
    }
  }
  // Don't remember a "held back" verdict when a source failed to answer: the next run checks again.
  const incomplete = (x: (typeof fresh)[number]) =>
    x.cached?.status === "unverified" && (x.cached.verification?.checked ?? []).some((c) => /did not respond/i.test(c));
  await Promise.all(fresh.filter((x) => !incomplete(x)).map((x) => cacheSet("intake-v5", x.key, x.cached)));

  // 4. Build feed items, hype check across all tips, memos and evidence.
  let feed: FeedItem[] = items.map(({ it, cached }) => {
    const d = cached as Decided;
    return {
      id: it.id,
      sessionId: it.sessionId,
      addedAt: it.addedAt,
      headline: it.headline,
      body: it.body,
      url: it.url,
      claimedSource: it.claimedSource,
      tier: d.tier,
      scopes: d.scopes,
      serious: d.serious,
      eventType: d.eventType,
      scan: d.scan,
      verification: d.verification,
      status: d.status,
      statusReason: d.statusReason,
    };
  });
  feed = feed.map((f) => {
    const hype = detectHype(f, feed);
    if (hype.flagged && f.status === "admitted" && f.tier === "T3") {
      return { ...f, hype, status: "unverified", statusReason: "Held back: this looks like coordinated hype (many near-identical posts or promise language)." };
    }
    return { ...f, hype };
  });

  const raw: Omit<EvidenceItem, "id">[] = [];
  const owner: number[] = [];
  feed.forEach((f, idx) => {
    const d = items[idx].cached as Decided;
    for (const scope of f.scopes ?? ["MACRO"]) {
      raw.push({
        ticker: scope,
        kind: "feed",
        source: `Tip · ${hostOf(f.url) || f.claimedSource.replace("_", " ")}`,
        url: f.url ?? "",
        fetchedAt: f.addedAt,
        tier: f.tier ?? "T3",
        passages: f.status === "quarantined" ? [clip(f.headline)] : d.passages,
        status: f.status ?? "unverified",
        origin: "user",
      });
      owner.push(idx);
    }
    // Confirming sources become evidence too, so the Judge can cite the trusted report itself.
    if (f.status === "admitted") {
      for (const s of f.verification?.sources ?? []) {
        for (const scope of f.scopes ?? ["MACRO"]) {
          raw.push({ ticker: scope, kind: "search", source: s.domain, url: s.url, fetchedAt: new Date().toISOString(), tier: s.tier, passages: [clip(s.title)], status: "admitted", origin: "live" });
          owner.push(-1);
        }
      }
    }
  });
  // assignIds drops duplicates, so its output can be shorter than `raw`: match each item back to
  // its tip by content key, never by position.
  const ownerByKey = new Map<string, number>();
  raw.forEach((r, i) => {
    const k = evidenceKey(r);
    if (!ownerByKey.has(k)) ownerByKey.set(k, owner[i]);
  });
  const withIds = assignIds(raw, ctx.evidence);
  const known = new Set(ctx.evidence.map((x) => x.id));
  const newEvidence = withIds.filter((e) => !known.has(e.id));
  for (const e of withIds) {
    const idx = ownerByKey.get(evidenceKey(e)) ?? -1;
    if (idx >= 0 && !feed[idx].evidenceId) feed[idx] = { ...feed[idx], evidenceId: e.id };
  }

  for (const f of feed) {
    const tag = f.status === "admitted" ? "Accepted" : f.status === "quarantined" ? "Set aside" : "Held back";
    emit(
      memo({
        runId,
        from: f.status === "quarantined" && f.scan?.flagged ? "sentinel" : "verifier",
        kind: "verdict",
        stage: "guard",
        text: `${tag}: “${shorten(f.headline, 70)}”. ${f.statusReason}`,
        payload: { feedItemId: f.id, status: f.status, verification: f.verification, hiddenText: f.scan?.hiddenText ?? [] },
        evidenceIds: f.evidenceId ? [f.evidenceId] : [],
      }),
    );
    if (f.status === "admitted") {
      emit(memo({ runId, from: "chief", kind: "result", stage: "guard", text: `This tip affects ${(f.scopes ?? []).join(", ")} (${f.eventType ?? "other"}).`, evidenceIds: f.evidenceId ? [f.evidenceId] : [] }));
    }
  }
  return { feed, evidence: newEvidence };
}
