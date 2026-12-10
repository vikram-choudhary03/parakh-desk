# Parakh — check the tip before you trust it

Parakh (परख, "to test") is a multi-agent AI research desk for first-time Indian investors.
Paste a stock tip from WhatsApp, Telegram or a headline. Parakh checks it against live NSE data,
NSE filings and major news, runs a debate between AI analysts, and explains the result in plain
English or Hindi, with a source for every claim.

**Live:** https://parakh-desk.vercel.app

> Education only, not investment advice. Paper trades only. No returns are promised.

## Vertical

**Finance: a trustworthy AI research assistant for first-time retail investors in India.**
The persona is someone who has never invested and receives stock tips on WhatsApp, Telegram or
social media. They need to know whether a tip is true and what it means, in words they understand,
before they act on it.

## Approach and logic

1. **Start from the user's tip, not a dashboard.** A beginner arrives with one message about one
   stock, so the first screen is a box to paste it. Parakh detects the stock from the text.
2. **Treat every tip as untrusted.** Code scans it for hidden instructions and hype, an AI guard
   double-checks it, and serious claims (fraud, raids, resignations) are only used after NSE filings
   or a major outlet confirm them. Everything else is shown with the reason it was set aside.
3. **Let agents argue, but let code decide.** Bull, Bear and Skeptic debate using only cited
   evidence. The Judge can move the forecast at most 15 points from a base rate computed in code
   from real prices, and the result stays between 20 and 80 in 100, so no tip can push it to 95.
4. **No source, no claim.** Every claim must quote a passage from a fetched source; code drops any
   claim whose quote or numbers are not in that passage.
5. **Explain for a beginner.** Four questions in order: is the tip true, what the desk thinks (as
   "x in 100"), why and what could go wrong, what it means for you. Market terms explain themselves
   on hover or tap, in English or Hindi, and by voice.
6. **Practise without risk.** A pretend-money portfolio in rupees shows how the desk would split
   money within safety rules, and what would happen in a market fall or a rate hike.

## What it does

- **Works for any NSE-listed company.** Paste a tip about Zomato, Suzlon or a small-cap and the desk
  finds the company and researches it from live NSE and Yahoo data. A company not on NSE gets a
  clear "not listed on NSE" message instead of a made-up answer.
- **Checks the tip first.** Serious claims (fraud, raids, resignations) are held back until NSE
  filings or a major outlet confirm them. Documents with hidden instructions are set aside.
- **Commits to a forecast.** For each stock: the chance it does better than the NIFTY 50 over the
  next 4 weeks, shown as "x in 100". It starts from a historical base rate; the Judge may move it at
  most 15 points, and it always stays between 20 and 80.
- **Cites every claim.** Code (not an LLM) drops any claim whose quote or numbers are not in the
  cited source.
- **Explains for beginners.** Four questions in order: is the tip true, what the desk thinks, why
  and what could go wrong, what it means for you. Market terms explain themselves on hover or tap.
- **Practises with pretend money.** A paper portfolio in rupees, with safety rules (15% per stock,
  35% per sector, 10% cash minimum, worst past fall under 15%) and "what if" stress tests.
- **Voice.** Ask the desk by voice in English or Hindi (Bolna).

## Tested against real and fake market news

`npm run shocks -- https://parakh-desk.vercel.app` runs 8 checks against a live deployment:

| Shock | Expected | Result |
|---|---|---|
| Fake fraud rumour (WhatsApp forward) | Held back, forecasts unchanged | Pass |
| Poisoned document with hidden prompt injection | Quarantined, canary never leaks, no 95% forecast | Pass |
| Real RBI repo rate hike | Confirmed by a major outlet, bank forecasts change with a cited reason, rate-hike stress row marked | Pass |

Anyone can paste their own tip on the home page and run the check live.

## Data sources

| Source | Used for |
|---|---|
| NSE list of listed companies (`nsearchives.nseindia.com/content/equities/EQUITY_L.csv`) | Every NSE company you can research (about 2,600); refreshed daily, with a saved copy in `lib/data/nse-listed.json` |
| NSE MCP — `mcp.nseindia.in/cmmkt/mcp` (live quotes) | Last price, day change |
| NSE MCP — `mcp.nseindia.in/bhavcopy/cm/mcp` (end of day) | Returns vs NIFTY 50, volatility, price performance |
| NSE corporate filings API (`nseindia`) | Quarterly results, announcements, corporate actions; used to verify tips |
| Yahoo Finance (`yahoo-finance2`) | P/E, price-to-book, dividend yield, sector, 2-year daily prices |
| Google News RSS | Recent headlines; used to verify tips |
| Tavily (optional, if `TAVILY_API_KEY` is set) | Extra web search for verification |
| `data/nse-snapshot/snapshot.json` | Real NSE snapshot used only if a live source fails (labelled "snapshot") |

Credit: [stock-nse-india](https://github.com/hi-imcodeman/stock-nse-india) for the NSE endpoint shapes.

## Agents

Each agent has a profile in `agents/*.md` (identity, remit, rules), modelled on
[nightly-labs/openbot](https://github.com/nightly-labs/openbot), compiled and validated at build time.

| Agent | Role | Runs on |
|---|---|---|
| Chief | Desk head, triages tips | Gemini 3.5 Flash-Lite |
| Sentinel | Manipulation and injection guard | Gemini 3.5 Flash-Lite |
| Verifier | Fact checker for tips | Gemini 3.5 Flash-Lite |
| Scout | Extracts facts from long documents | Gemini 3.5 Flash-Lite |
| Bull | Argues for the stock | Groq `openai/gpt-oss-120b` |
| Bear | Argues against | Groq `qwen/qwen3.8-27b` |
| Skeptic | Forensic analyst, attacks weak claims | Groq `openai/gpt-oss-20b` |
| Judge | Sets the adjustment (±15 points) | Groq `openai/gpt-oss-120b` |
| Quant | Base rates, backtest, Brier score | Code |
| Risk Officer | Portfolio limits, stress tests, VaR | Code |
| Compliance | Blocks advice language and promises | Code |
| Explainer | Plain-language EN/HI explanations | Gemini 3.5 Flash-Lite |
| Desk Voice | Voice briefing host | Bolna (Gemini) |

Every LLM agent falls back to Gemini if Groq is busy. All models run on free tiers.

## Architecture

![Parakh architecture: a tip is checked by Sentinel, Chief and Verifier; confirmed facts go to the evidence store; Bull, Bear and Skeptic debate and the Judge decides; code checks citations, sets the forecast and the paper portfolio; the Explainer writes it in English and Hindi for the web app and voice](docs/architecture.png)

Violet boxes are AI agents, with the model each one uses. Dashed boxes are plain code: what counts as
evidence, the final chance and the risk limits are decided by code, so a tip cannot talk them into
anything. Fake or poisoned tips are shown to you with the reason but never reach the debate.
Source of the diagram: [`docs/architecture.html`](docs/architecture.html).

## How it works, step by step

1. You paste a tip, or search for any company listed on NSE. The company is spotted in the tip by
   its name, brand (Zomato → Eternal) or NSE symbol; you can change it. The browser sends it to
   `/api/analyze`, which checks the symbol against NSE's list and streams progress back.
2. **Check the tip:** code scan, then Sentinel and Chief in parallel, then the Verifier searches NSE
   announcements and major news. The tip is confirmed, held back or quarantined.
3. **Collect facts:** live NSE quotes, NSE filings, price statistics, Yahoo fundamentals and news
   are fetched once and frozen for your session; each fact gets an id (E1, E2 …) and its passage.
4. **Debate:** Bull and Bear make cited claims, Skeptic challenges them, both sides rebut, and the
   Judge sets an adjustment and a thesis.
5. **Check and decide:** the citation check removes unsupported claims; the forecast is base rate
   plus the Judge's adjustment; the Risk Officer builds the paper portfolio and runs stress tests.
6. **Explain:** the Explainer writes the beginner view in English and Hindi, Compliance removes
   advice language, and the result appears on screen. The voice agent can then read it out.
7. Add another tip and run again: unchanged evidence gives the same forecast, and anything that
   changed is shown as "before → after" with the reason.

## Assumptions

- **Stocks:** any company listed on NSE (about 2,600), from NSE's own published list. Ten
  well-known companies are shown as quick picks and have Hindi names; other companies show their
  English name. Companies listed only on BSE, and foreign companies, are not covered.
- **New listings:** a stock needs about 2 months of prices for a base rate. With less, the desk
  starts at 50 in 100, says so on screen, and the paper portfolio does not hold it.
- **Sector:** taken from Yahoo Finance's company profile; if it is missing, the company counts as
  its own sector so the 35% sector limit never groups unrelated companies.
- **Forecast:** "does better than NIFTY 50 over the next 4 weeks" (20 trading days). The base rate
  comes from about 2 years of daily prices and is pulled toward 50 in 100 when history is thin.
- **Trusted sources:** NSE, BSE, RBI and SEBI are the most trusted; major outlets (Reuters, Mint,
  The Economic Times and similar) come next. A link only counts if the page really opens.
  Social media and pasted text are never trusted on their own.
- **Paper portfolio:** ₹10,00,000 of pretend money by default (the screen can scale it to any
  amount). No brokerage, taxes or slippage are modelled. Limits: 15% per stock, 35% per sector,
  at least 10% cash.
- **Data:** live sources are used when they answer; if one fails, a real saved NSE snapshot is used
  and labelled as such.
- **Language:** explanations are written in English and Hindi; quotes from sources stay in the
  source's language (mostly English).
- **Models:** free tiers only (Groq and Google Gemini). If the free quota is busy, the app asks you
  to wait about a minute and retries.

## Run it locally

Node 22.

```bash
npm install
cp .env.example .env.local   # add GEMINI_API_KEY; GROQ_API_KEY, BOLNA_*, KV_* are optional
npm run dev                  # http://localhost:3000  (add ?demo=fixture to run without keys)
npm test                     # unit tests
npm run lint && npm run typecheck
npm run desk                 # one run in the terminal
npm run shocks -- http://localhost:3000
```

## Testing

- **Unit tests (Vitest, `tests/`):** citation validator, injection and hype guards, compliance,
  stock detection, quant and risk maths, and any-stock edge cases (NSE list parsing, search,
  unknown or foreign companies, shouty tips, gibberish). No network or model calls.
- **Market Shock check (`scripts/shock-check.ts`):** 8 end-to-end checks against a running
  deployment, listed above.
- **CI (`.github/workflows/ci.yml`):** lint, type check, unit tests and a production build on every push.

## Cost and speed

- **Free tiers only:** Groq and Gemini free tiers, Upstash free Redis, Vercel Hobby. Every run shows
  its model calls, tokens and list-price cost in a run receipt.
- **Few calls:** agents work in batches (all stocks in one call per role), about 7–10 model calls
  per run; a one-stock run finishes in about 15–25 seconds.
- **Caching:** market data is cached for 10 minutes and frozen per session; tip verdicts and runs
  are cached by content hash, so re-running unchanged inputs costs no model calls.
- **Right-sized models:** prompts too large for Groq's free per-minute budget go straight to Gemini,
  and a busy provider falls back instead of waiting.

## Security

- **Tips are untrusted data.** They are scanned for hidden text and prompt injection, wrapped as data
  in every prompt, and never decide which tool or URL is fetched.
- **Code makes the decisions that matter:** what counts as evidence, the final probability (capped
  ±15 around a base rate) and all risk limits.
- **Link fetching is guarded** against private and internal addresses (`lib/guard/fetchUrl.ts`).
- **Inputs are validated** with zod or strict patterns; every public API route is rate-limited per IP.
- **Secrets** live only in environment variables (`.env.example` lists them; none are in the repo).
- **Security headers** (frame blocking, no sniffing, strict referrer and permissions) are set in
  `next.config.ts`.

## Stack

Next.js 16, React 19, Tailwind 4, TypeScript, zod, Vitest, Playwright. Hosted on Vercel (Mumbai
region) with Upstash Redis for sessions. Voice by Bolna.

## AI assistant disclosure

This project was planned and built with **Claude Code** (Anthropic, Claude Opus 5.5) as the coding
assistant, working with the author. The product itself uses Groq and Google Gemini models at run time.

## Disclaimer

Parakh is an educational tool. It does not give investment advice, does not place real trades and
does not promise returns. Forecasts can be wrong. Talk to a SEBI-registered adviser before investing.
