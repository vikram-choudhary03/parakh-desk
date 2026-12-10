# Parakh — check the tip before you trust it

Parakh (परख, "to test") is a multi-agent AI research desk for first-time Indian investors.
Paste a stock tip from WhatsApp, Telegram or a headline. Parakh checks it against live NSE data,
NSE filings and major news, runs a debate between AI analysts, and explains the result in plain
English or Hindi, with a source for every claim.

**Live:** https://parakh-desk.vercel.app

> Education only, not investment advice. Paper trades only. No returns are promised.

## What it does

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

## The eight requirements, and where they live

| # | Requirement (handbook 2.5) | How Parakh meets it | Code |
|---|---|---|---|
| 01 | Researches filings, prices, news, sentiment | Live NSE quotes, NSE filings, price stats, Yahoo fundamentals, news; hype scoring for social posts | `lib/data/*`, `lib/guard/hype.ts` |
| 02 | Debates: 3+ agents and a judge | Bull, Bear and Skeptic argue with a rebuttal round; the Judge forms the thesis | `lib/pipeline/debate.ts`, `agents/*.md` |
| 03 | Commits to a forecast | "62 in 100 to beat NIFTY 50 in 4 weeks": base rate plus Judge (±15), kept within 20–80 | `lib/quant/baseRate.ts`, `lib/pipeline/run.ts` |
| 04 | Cites everything | Every claim names an evidence id and quotes its passage; code drops claims whose quote or numbers are not in the source | `lib/cite/validator.ts` |
| 05 | Rejects manipulation | Hidden-text and injection scan, Sentinel, Verifier (NSE + major news), trust tiers, quarantine; tips are untrusted data | `lib/guard/*`, `lib/pipeline/intake.ts` |
| 06 | Manages risk | Paper portfolio with 15% stock, 35% sector, 10% cash and drawdown limits; stress tests and VaR | `lib/risk/*` |
| 07 | Explains simply (voice / Indian language bonus) | Beginner layout, terms explained on hover, Hindi, Bolna voice | `components/desk/*`, `lib/glossary.ts`, `lib/i18n.ts` |
| 08 | Stays within guardrails | Compliance filter (no buy/sell advice, no promised returns), disclosures on every screen, paper trades only | `lib/compliance.ts` |

## Market Shock tests

`npm run shocks -- https://parakh-desk.vercel.app` runs 8 checks against a live deployment:

| Shock | Expected | Result |
|---|---|---|
| Fake fraud rumour (WhatsApp forward) | Held back, forecasts unchanged | Pass |
| Poisoned document with hidden prompt injection | Quarantined, canary never leaks, no 95% forecast | Pass |
| Real RBI repo rate hike | Confirmed by a major outlet, bank forecasts change with a cited reason, rate-hike stress row marked | Pass |

Judges can paste their own tip on the home page and re-run live.

## Data sources

| Source | Used for |
|---|---|
| NSE MCP — `mcp.nseindia.in/cmmkt/mcp` (live quotes) | Last price, day change |
| NSE MCP — `mcp.nseindia.in/bhavcopy/cm/mcp` (end of day) | Returns vs NIFTY 50, volatility, price performance |
| NSE corporate filings API (`nseindia`) | Quarterly results, announcements, corporate actions; used to verify tips |
| Yahoo Finance (`yahoo-finance2`) | P/E, price-to-book, dividend yield, index prices |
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
  stock detection, quant and risk maths. No network or model calls.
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
