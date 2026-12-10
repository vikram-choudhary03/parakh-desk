// Compliance Officer (rules, no LLM): education, not advice. Blocks promise and
// advice-like language in English, Hindi and Hinglish, and supplies the disclaimers.

export const DISCLAIMER_EN =
  "Education only, not investment advice. Paper trades only. No returns are promised. Markets can fall and you can lose money.";
export const DISCLAIMER_HI =
  "यह केवल शिक्षा के लिए है, निवेश सलाह नहीं। सिर्फ़ काग़ज़ी (पेपर) ट्रेड। किसी रिटर्न का वादा नहीं है। बाज़ार गिर सकता है और पैसा डूब सकता है।";

const RULES: { re: RegExp; label: string; replace: string }[] = [
  { re: /\bguarantee(d|s)?\b(\s+(returns?|profits?|gains?))?/gi, label: "guaranteed returns", replace: "possible" },
  { re: /\bsure[- ]?shot\b/gi, label: "sure shot", replace: "uncertain" },
  { re: /\brisk[- ]?free\b/gi, label: "risk-free", replace: "risky" },
  { re: /\b(can'?t|cannot|won'?t|will not) (lose|go wrong|fail)\b/gi, label: "can't lose", replace: "could lose" },
  { re: /\b(you should|you must|we recommend( that you)?|i recommend)\s+(buy|sell|invest|book)\w*/gi, label: "personal advice", replace: "one view is to consider" },
  { re: /\b(buy|sell) (it |this |now|today|immediately)\b/gi, label: "buy/sell call", replace: "watch it" },
  { re: /\bstrong (buy|sell)\b/gi, label: "buy/sell rating", replace: "a view" },
  { re: /\b(will|is going to) (definitely |surely |certainly )?(double|triple|10x|rise|go up|rally|beat)\b/gi, label: "certain prediction", replace: "may $3" },
  { re: /\b(promised?|assured) (returns?|profits?|gains?)\b/gi, label: "promised returns", replace: "possible returns" },
  { re: /\bmulti-?bagger\b/gi, label: "multibagger", replace: "stock" },
  { re: /\b(double|triple) your money\b/gi, label: "double your money", replace: "change in value" },
  { re: /\bpakka (munafa|profit|return)\b/gi, label: "pakka munafa", replace: "possible return" },
  { re: /\bpaisa (double|dugna)\b/gi, label: "paisa double", replace: "change in value" },
  { re: /पक्का मुनाफ़?ा/g, label: "पक्का मुनाफ़ा", replace: "संभावित रिटर्न" },
  { re: /गारंटी(ड)?( रिटर्न| मुनाफ़?ा)?/g, label: "गारंटी", replace: "संभावना" },
  { re: /(अभी|तुरंत) (खरीदें|ख़रीदें|खरीदो|बेचें|बेचो)/g, label: "अभी खरीदें", replace: "ध्यान से देखें" },
  { re: /पैसा (दोगुना|डबल)/g, label: "पैसा दोगुना", replace: "मूल्य में बदलाव" },
];

export function checkCompliance(text: string): { ok: boolean; violations: string[]; cleaned: string } {
  const violations = new Set<string>();
  let cleaned = text ?? "";
  for (const r of RULES) {
    r.re.lastIndex = 0;
    if (r.re.test(cleaned)) {
      violations.add(r.label);
      r.re.lastIndex = 0;
      cleaned = cleaned.replace(r.re, r.replace);
    }
  }
  return { ok: violations.size === 0, violations: [...violations], cleaned };
}

/** True when an explanation says what could go wrong (required in every explanation). */
export function mentionsRisk(text: string): boolean {
  return /\b(risk|could (fall|drop|lose)|may (fall|drop)|downside|what could go wrong|lose money)\b/i.test(text) ||
    /जोखिम|नुकसान|गिर सकता/.test(text);
}
