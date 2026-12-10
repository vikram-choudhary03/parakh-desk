// Plain-language meanings for the market words a first-time investor meets in Parakh.
// The UI underlines these words and explains them on hover (desktop) or tap (mobile).

import type { Lang } from "@/lib/i18n";

export type TermId =
  | "nifty" | "index" | "beatMarket" | "pe" | "pb" | "beta" | "volatility" | "drawdown"
  | "repo" | "rbi" | "bps" | "sector" | "dividend" | "filing" | "results" | "npa"
  | "paper" | "stress" | "cash" | "diversification" | "baseRate" | "margin" | "deposits";

export interface GlossaryEntry {
  title: Record<Lang, string>;
  meaning: Record<Lang, string>;
  /** Words in text that should get this explanation. Longest first wins. */
  match: Record<Lang, string[]>;
}

export const GLOSSARY: Record<TermId, GlossaryEntry> = {
  nifty: {
    title: { en: "NIFTY 50", hi: "NIFTY 50" },
    meaning: {
      en: "A list of India's 50 biggest companies on the NSE. Its value is used as a score for how the whole market is doing.",
      hi: "NSE पर भारत की 50 सबसे बड़ी कंपनियों की सूची। इसकी क़ीमत से पता चलता है कि पूरा बाज़ार कैसा कर रहा है।",
    },
    match: { en: ["NIFTY 50", "Nifty 50", "NIFTY"], hi: ["NIFTY 50", "निफ़्टी 50", "निफ्टी 50"] },
  },
  index: {
    title: { en: "Stock market index", hi: "शेयर बाज़ार इंडेक्स" },
    meaning: {
      en: "One number that tracks a group of stocks together, like the NIFTY 50. If it goes up, most big stocks went up.",
      hi: "एक संख्या जो कई शेयरों को साथ में ट्रैक करती है, जैसे NIFTY 50। यह बढ़े तो ज़्यादातर बड़े शेयर बढ़े।",
    },
    match: { en: ["broader index", "the index", "index"], hi: ["सूचकांक", "इंडेक्स"] },
  },
  beatMarket: {
    title: { en: "Do better than the market", hi: "बाज़ार से बेहतर करना" },
    meaning: {
      en: "The stock's price rises more (or falls less) than the NIFTY 50 over the same 4 weeks. It can still lose money if the whole market falls.",
      hi: "उन्हीं 4 हफ़्तों में शेयर का भाव NIFTY 50 से ज़्यादा बढ़े (या कम गिरे)। पूरा बाज़ार गिरे तो फिर भी पैसा घट सकता है।",
    },
    match: { en: ["do better than the market", "beat the market", "the market"], hi: ["बाज़ार से बेहतर", "बाज़ार से आगे"] },
  },
  pe: {
    title: { en: "P/E ratio", hi: "P/E अनुपात" },
    meaning: {
      en: "How many rupees investors pay for each ₹1 the company earns in a year. A higher number means the stock is more expensive for its profit.",
      hi: "कंपनी की सालाना ₹1 कमाई के लिए निवेशक कितने रुपये देते हैं। संख्या ज़्यादा हो तो शेयर अपने मुनाफ़े के हिसाब से महँगा है।",
    },
    match: { en: ["P/E ratio", "P/E", "price-to-earnings", "times earnings"], hi: ["P/E"] },
  },
  pb: {
    title: { en: "Price-to-book", hi: "प्राइस-टू-बुक" },
    meaning: {
      en: "The share price compared with what the company owns minus what it owes, per share. Above 1 means people pay more than the books say it is worth.",
      hi: "शेयर का भाव, कंपनी की संपत्ति में से कर्ज़ घटाकर प्रति शेयर मूल्य की तुलना में। 1 से ऊपर का मतलब: किताबों से ज़्यादा क़ीमत दी जा रही है।",
    },
    match: { en: ["price-to-book", "price to book", "P/B"], hi: ["प्राइस-टू-बुक", "P/B"] },
  },
  beta: {
    title: { en: "Beta", hi: "बीटा" },
    meaning: {
      en: "How much a stock tends to move when the market moves. Beta 1.2 means it usually moves about 20% more than the NIFTY 50, up or down.",
      hi: "बाज़ार हिलने पर शेयर कितना हिलता है। बीटा 1.2 का मतलब: यह आमतौर पर NIFTY 50 से लगभग 20% ज़्यादा ऊपर-नीचे होता है।",
    },
    match: { en: ["beta"], hi: ["बीटा"] },
  },
  volatility: {
    title: { en: "Volatility", hi: "उतार-चढ़ाव" },
    meaning: {
      en: "How much the price jumps around. High volatility means bigger swings, both up and down.",
      hi: "भाव कितना ऊपर-नीचे होता है। ज़्यादा उतार-चढ़ाव का मतलब बड़े झटके, दोनों तरफ़।",
    },
    match: { en: ["volatility", "price swings"], hi: ["उतार-चढ़ाव", "अस्थिरता"] },
  },
  drawdown: {
    title: { en: "Drawdown (worst fall)", hi: "सबसे बड़ी गिरावट" },
    meaning: {
      en: "The biggest drop from a high point to a low point before recovering. It shows how bad things got at their worst.",
      hi: "ऊँचे स्तर से निचले स्तर तक की सबसे बड़ी गिरावट। यह बताता है कि सबसे बुरे समय में हालत कितनी ख़राब हुई।",
    },
    match: { en: ["drawdown", "worst past fall", "worst fall"], hi: ["सबसे बड़ी गिरावट"] },
  },
  repo: {
    title: { en: "Repo rate", hi: "रेपो रेट" },
    meaning: {
      en: "The interest rate at which the RBI lends to banks. When it goes up, loans like home and car loans usually get costlier.",
      hi: "वह ब्याज दर जिस पर RBI बैंकों को कर्ज़ देता है। यह बढ़े तो घर और गाड़ी के कर्ज़ आमतौर पर महँगे हो जाते हैं।",
    },
    match: { en: ["repo rate", "interest rates", "rate hike"], hi: ["रेपो रेट", "रेपो दर", "ब्याज दर"] },
  },
  rbi: {
    title: { en: "RBI", hi: "RBI" },
    meaning: {
      en: "The Reserve Bank of India: the country's central bank. It sets interest rates and watches over banks.",
      hi: "भारतीय रिज़र्व बैंक: देश का केंद्रीय बैंक। यह ब्याज दरें तय करता है और बैंकों पर नज़र रखता है।",
    },
    match: { en: ["RBI"], hi: ["RBI", "रिज़र्व बैंक"] },
  },
  bps: {
    title: { en: "Basis points", hi: "बेसिस पॉइंट" },
    meaning: {
      en: "A small unit for interest rates. 100 basis points = 1%. So 50 basis points = 0.5%.",
      hi: "ब्याज दर की छोटी इकाई। 100 बेसिस पॉइंट = 1%। यानी 50 बेसिस पॉइंट = 0.5%।",
    },
    match: { en: ["basis points", "bps"], hi: ["बेसिस पॉइंट"] },
  },
  sector: {
    title: { en: "Sector", hi: "सेक्टर" },
    meaning: {
      en: "A group of companies in the same kind of business, like banks or IT. Stocks in one sector often rise and fall together.",
      hi: "एक जैसे कारोबार वाली कंपनियों का समूह, जैसे बैंक या IT। एक सेक्टर के शेयर अक्सर साथ में चढ़ते-गिरते हैं।",
    },
    match: { en: ["sector", "industry"], hi: ["सेक्टर", "उद्योग"] },
  },
  dividend: {
    title: { en: "Dividend", hi: "डिविडेंड (लाभांश)" },
    meaning: {
      en: "A share of the company's profit paid out to people who own its shares.",
      hi: "कंपनी के मुनाफ़े का हिस्सा जो उसके शेयर रखने वालों को दिया जाता है।",
    },
    match: { en: ["dividend"], hi: ["डिविडेंड", "लाभांश"] },
  },
  filing: {
    title: { en: "NSE filing", hi: "NSE फ़ाइलिंग" },
    meaning: {
      en: "An official notice a company must send to the stock exchange. It is the most reliable source for company news.",
      hi: "आधिकारिक सूचना जो कंपनी को शेयर बाज़ार (एक्सचेंज) को भेजनी होती है। कंपनी की ख़बर का सबसे भरोसेमंद स्रोत।",
    },
    match: { en: ["NSE filings", "NSE filing", "exchange filing", "filings"], hi: ["NSE फ़ाइलिंग", "फ़ाइलिंग", "फाइलिंग"] },
  },
  results: {
    title: { en: "Quarterly results", hi: "तिमाही नतीजे" },
    meaning: {
      en: "The company's sales and profit for the last 3 months, published every quarter.",
      hi: "पिछले 3 महीनों की कंपनी की बिक्री और मुनाफ़ा, जो हर तिमाही जारी होते हैं।",
    },
    match: { en: ["quarterly results", "quarterly profit", "profit after tax"], hi: ["तिमाही नतीजे", "तिमाही"] },
  },
  npa: {
    title: { en: "Bad loans (NPA)", hi: "ख़राब कर्ज़ (NPA)" },
    meaning: {
      en: "Loans a bank has given that are not being paid back. More bad loans means less profit for the bank.",
      hi: "बैंक के वे कर्ज़ जो वापस नहीं आ रहे। ख़राब कर्ज़ ज़्यादा तो बैंक का मुनाफ़ा कम।",
    },
    match: { en: ["bad loans", "NPA"], hi: ["ख़राब कर्ज़", "खराब कर्ज", "NPA"] },
  },
  paper: {
    title: { en: "Paper trading", hi: "काग़ज़ी सौदे" },
    meaning: {
      en: "Practising with pretend money. Nothing is really bought or sold, so you can learn without losing anything.",
      hi: "नकली पैसे से अभ्यास। असल में कुछ ख़रीदा-बेचा नहीं जाता, इसलिए बिना नुक़सान के सीख सकते हैं।",
    },
    match: { en: ["pretend money", "paper portfolio", "paper trades"], hi: ["नकली पैसे", "काग़ज़ी"] },
  },
  stress: {
    title: { en: "Stress test", hi: "स्ट्रेस टेस्ट" },
    meaning: {
      en: "A what-if check: if something bad happened tomorrow, how much would this pretend money go down?",
      hi: "अगर-तो जाँच: कल कुछ बुरा हो जाए तो यह नकली पैसा कितना घटेगा?",
    },
    match: { en: ["stress test"], hi: ["स्ट्रेस टेस्ट"] },
  },
  cash: {
    title: { en: "Cash", hi: "नकद" },
    meaning: {
      en: "Money kept aside and not put in any stock. It doesn't rise or fall with the market.",
      hi: "पैसा जो किसी शेयर में नहीं लगाया गया। यह बाज़ार के साथ नहीं घटता-बढ़ता।",
    },
    match: { en: ["in cash"], hi: ["नकद"] },
  },
  diversification: {
    title: { en: "Diversification", hi: "पैसा बाँटकर लगाना" },
    meaning: {
      en: "Spreading money across different stocks and sectors, so one bad surprise can't hurt everything.",
      hi: "पैसे को अलग-अलग शेयरों और सेक्टरों में बाँटना, ताकि एक बुरी ख़बर सब कुछ न बिगाड़े।",
    },
    match: { en: ["diversification", "diversify", "in one stock"], hi: ["एक ही स्टॉक", "एक ही शेयर"] },
  },
  baseRate: {
    title: { en: "Base rate", hi: "पुराना औसत" },
    meaning: {
      en: "How often this stock beat the NIFTY 50 over 4 weeks in the last few years. The desk starts from this before reading any news.",
      hi: "पिछले कुछ सालों में 4 हफ़्तों में यह शेयर कितनी बार NIFTY 50 से आगे रहा। डेस्क कोई ख़बर पढ़ने से पहले यहीं से शुरू करता है।",
    },
    match: { en: ["base rate"], hi: ["पुराना औसत"] },
  },
  margin: {
    title: { en: "Lending margin", hi: "कर्ज़ पर कमाई का अंतर" },
    meaning: {
      en: "The gap between what a bank earns on loans and what it pays on deposits. A thinner gap means less profit per loan.",
      hi: "बैंक कर्ज़ पर जितना कमाता है और जमा पर जितना देता है, उसका अंतर। अंतर घटे तो हर कर्ज़ पर मुनाफ़ा घटता है।",
    },
    match: { en: ["net interest margin", "lending margin"], hi: ["ब्याज मार्जिन"] },
  },
  deposits: {
    title: { en: "Deposits", hi: "जमा" },
    meaning: {
      en: "Money people keep in the bank. Banks lend this money out, so growing deposits help a bank grow.",
      hi: "लोगों का बैंक में रखा पैसा। बैंक यही पैसा कर्ज़ में देते हैं, इसलिए जमा बढ़ें तो बैंक बढ़ता है।",
    },
    match: { en: ["deposits"], hi: ["जमा"] },
  },
};

export interface TermHit {
  id: TermId;
  start: number;
  end: number;
}

const isWordChar = (ch: string | undefined) => !!ch && /[\p{L}\p{N}]/u.test(ch) && !/[ऀ-ॿ]/.test(ch);

/**
 * Finds the first place each glossary word appears in `text`. Matches don't overlap and
 * Latin words must stand alone (so "beta" doesn't match inside "alphabetical").
 */
export function findTerms(text: string, lang: Lang, only?: TermId[]): TermHit[] {
  const lower = text.toLowerCase();
  const candidates: { id: TermId; word: string }[] = [];
  for (const [id, e] of Object.entries(GLOSSARY) as [TermId, GlossaryEntry][]) {
    if (only && !only.includes(id)) continue;
    for (const w of [...e.match[lang], ...(lang === "hi" ? e.match.en : [])]) candidates.push({ id, word: w });
  }
  candidates.sort((a, b) => b.word.length - a.word.length);
  const hits: TermHit[] = [];
  const seen = new Set<TermId>();
  for (const { id, word } of candidates) {
    if (seen.has(id)) continue;
    const w = word.toLowerCase();
    let from = 0;
    while (from <= lower.length) {
      const i = lower.indexOf(w, from);
      if (i < 0) break;
      const end = i + w.length;
      const free = !hits.some((h) => i < h.end && end > h.start);
      const bounded = !isWordChar(text[i - 1]) && !isWordChar(text[end]);
      if (free && bounded) {
        hits.push({ id, start: i, end });
        seen.add(id);
        break;
      }
      from = i + 1;
    }
  }
  return hits.sort((a, b) => a.start - b.start);
}
