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

```mermaid
flowchart TD
    TIP(["You paste a tip"]):::you
    A["<b>1 · Check the tip</b><br/>Sentinel: looks for hidden instructions and hype<br/>Chief: works out which stock it is about<br/>Verifier: searches NSE filings and major news"]:::ai
    D[("Live data<br/>NSE · Yahoo Finance · Google News")]:::data
    B["<b>2 · Collect facts</b><br/>Scout and code gather facts<br/>Every fact keeps its source and passage"]:::code
    C["<b>3 · Debate</b><br/>Bull: reasons it could do better<br/>Bear: reasons it could do worse<br/>Skeptic: attacks weak points<br/>Judge: makes the final call"]:::ai
    E["<b>4 · Check and decide</b><br/>Citation check: removes any claim without a source<br/>Quant: starting chance from past prices<br/>Risk Officer: paper portfolio within safety limits"]:::code
    F["<b>5 · Explain</b><br/>Explainer: plain English and Hindi<br/>Compliance: no advice, no promised returns<br/>Voice: answers questions by speech"]:::ai
    OUT(["You see the result"]):::you

    TIP --> A
    A -- "only confirmed tips" --> B
    A -. "fake or poisoned tips: set aside" .-> OUT
    D --> B
    B --> C --> E --> F --> OUT

    classDef ai fill:#FFFFFF,stroke:#4A2EA3,stroke-width:2px,color:#1A2130,text-align:left
    classDef code fill:#FFFFFF,stroke:#5C6573,stroke-width:1px,color:#1A2130,text-align:left
    classDef data fill:#FFFFFF,stroke:#00806A,stroke-width:1px,color:#1A2130
    classDef you fill:#FFFFFF,stroke:#1A2130,stroke-width:1px,color:#1A2130
```

Violet borders are stages run by AI agents; grey borders are plain code. The steps that decide what
counts as evidence, the final chance and the risk limits are code, so a tip cannot talk them into
anything. The model each agent uses is in the agents table above.

## Run it locally

Node 22.

```bash
npm install
cp .env.example .env.local   # add GEMINI_API_KEY; GROQ_API_KEY, BOLNA_*, KV_* are optional
npm run dev                  # http://localhost:3000  (add ?demo=fixture to run without keys)
npm test                     # unit tests
npm run desk                 # one run in the terminal
npm run shocks -- http://localhost:3000
```

## Stack

Next.js 16, React 19, Tailwind 4, TypeScript, zod, Vitest, Playwright. Hosted on Vercel (Mumbai
region) with Upstash Redis for sessions. Voice by Bolna.

## AI assistant disclosure

This project was planned and built with **Claude Code** (Anthropic, Claude Opus 5.5) as the coding
assistant, working with the author. The product itself uses Groq and Google Gemini models at run time.

## Disclaimer

Parakh is an educational tool. It does not give investment advice, does not place real trades and
does not promise returns. Forecasts can be wrong. Talk to a SEBI-registered adviser before investing.
