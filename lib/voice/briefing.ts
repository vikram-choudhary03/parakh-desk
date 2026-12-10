// The spoken briefing for the voice agent: built only from the latest stored run, compliance
// checked, and kept under Bolna's 2 KB prompt-variable limit.

import type { RunResult, Ticker } from "@/lib/types";
import { checkCompliance, DISCLAIMER_EN, DISCLAIMER_HI } from "@/lib/compliance";
import { registerStocks, stockName } from "@/lib/data/universe";
import { outOf100, shorten, wholePct } from "@/lib/format";

const MAX_CHARS = 1900;
const MAX_HELD_TIPS = 2;
const HEADLINE_CHARS = 80;

type Lang = "en" | "hi";

function headline(run: RunResult, f: RunResult["forecasts"][number], lang: Lang): string {
  const n = outOf100(f.probability);
  if (lang === "hi") return `${stockName(f.ticker, "hi")}: अगले 4 हफ्तों में NIFTY 50 से बेहतर करने की संभावना 100 में से लगभग ${n} है।`;
  return `${stockName(f.ticker)} (${f.ticker}): about ${n} in 100 chance to beat NIFTY 50 in 4 weeks (${wholePct(f.probability)}).`;
}

function heldTipLine(tip: RunResult["feed"][number], lang: Lang): string {
  const h = shorten(tip.headline, HEADLINE_CHARS);
  if (lang === "hi") {
    return tip.status === "quarantined"
      ? `टिप "${h}" अलग रख दी गई, क्योंकि इसमें छिपे हुए निर्देश मिले।`
      : `टिप "${h}" रोक दी गई, क्योंकि किसी भरोसेमंद स्रोत ने इसकी पुष्टि नहीं की।`;
  }
  return `Tip "${h}" was ${tip.status === "quarantined" ? "set aside" : "held back"}: ${tip.statusReason ?? ""}`;
}

/** A compliance-checked briefing under 2 KB, built only from the latest run. */
export function buildBriefing(run: RunResult | null, lang: Lang, ticker?: Ticker): string {
  if (!run) return lang === "hi" ? "डेस्क ने अभी कोई रिसर्च नहीं की है।" : "The desk has not run any research yet.";
  registerStocks(run.stocks);
  const forecasts = ticker ? run.forecasts.filter((f) => f.ticker === ticker) : run.forecasts;
  const lines = forecasts.map((f) => {
    const explained = run.explain.perTicker[f.ticker]?.[lang];
    const fallback = `${f.thesis} Reason: ${f.reasons[0]?.text ?? ""} Risk: ${f.risks[0]?.text ?? ""}`;
    return `${headline(run, f, lang)} ${explained || fallback}`;
  });
  const held = run.feed.filter((x) => x.status !== "admitted").slice(0, MAX_HELD_TIPS).map((x) => heldTipLine(x, lang));
  const text = checkCompliance([...lines, ...held, lang === "hi" ? DISCLAIMER_HI : DISCLAIMER_EN].join("\n")).cleaned;
  return shorten(text, MAX_CHARS);
}
