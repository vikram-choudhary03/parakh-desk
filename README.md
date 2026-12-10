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
    U(["Investor: pastes a tip or picks stocks"]):::user

    subgraph SRC["Live data sources"]
        NSE1["NSE MCP<br/>live quotes"]
        NSE2["NSE MCP<br/>end-of-day stats"]
        NSEF["NSE filings API<br/>results, announcements"]
        YF["Yahoo Finance<br/>P/E, P/B, index"]
        GN["Google News RSS"]
    end

    subgraph GUARD["1 · Guard the tip"]
        SCAN["Code scan<br/>hidden text, hype patterns"]:::code
        SEN["Sentinel<br/>manipulation guard<br/><i>Gemini Flash-Lite</i>"]:::llm
        CHF["Chief<br/>triage: which stocks, what event<br/><i>Gemini Flash-Lite</i>"]:::llm
        VER["Verifier<br/>fact checker: searches NSE filings<br/>and major news for the claim<br/><i>Gemini Flash-Lite</i>"]:::llm
        GATE{"Admitted /<br/>Held back /<br/>Quarantined"}
    end

    subgraph EVID["2 · Evidence"]
        GATHER["Gather<br/>one frozen snapshot per session"]:::code
        SCOUT["Scout<br/>extracts facts from long documents<br/><i>Gemini Flash-Lite</i>"]:::llm
        EV[("Evidence store<br/>E1, E2 … each with source + passage")]
    end

    subgraph DEBATE["3 · Debate"]
        BULL["Bull<br/>argues for<br/><i>Groq gpt-oss-120b</i>"]:::llm
        BEAR["Bear<br/>argues against<br/><i>Groq qwen3.8-27b</i>"]:::llm
        SKEP["Skeptic<br/>attacks weak claims<br/><i>Groq gpt-oss-20b</i>"]:::llm
        JUDGE["Judge<br/>adjusts at most ±15 points<br/><i>Groq gpt-oss-120b</i>"]:::llm
        CITE["Citation validator<br/>drops claims whose quote or<br/>numbers are not in the source"]:::code
    end

    subgraph DECIDE["4 · Decide and manage risk"]
        QUANT["Quant<br/>base rate from 2 years of NSE prices,<br/>backtest, Brier score"]:::code
        FC["Forecast<br/>base rate + Judge, kept in 20–80%"]:::code
        RISK["Risk Officer<br/>15% stock, 35% sector, 10% cash,<br/>drawdown limit, stress tests"]:::code
    end

    subgraph EXPLAIN["5 · Explain"]
        EXP["Explainer<br/>plain English + Hindi<br/><i>Gemini Flash-Lite</i>"]:::llm
        COMP["Compliance<br/>no advice, no promised returns"]:::code
    end

    UI["Parakh web app<br/>results stream live"]:::user
    VOICE["Desk Voice<br/>spoken Q&A, EN/HI<br/><i>Bolna</i>"]:::llm

    U --> SCAN --> SEN & CHF
    SEN --> VER
    CHF --> VER
    VER --> GATE
    GATE -- "admitted only" --> EV
    GATE -- "held back or quarantined:<br/>shown to the user, never used" --> HELD["Set-aside tips<br/>listed with the reason"]:::code

    NSE1 & NSE2 & NSEF & YF & GN --> GATHER --> EV
    SCOUT --> EV

    EV --> BULL & BEAR
    BULL --> SKEP
    BEAR --> SKEP
    SKEP -- "rebuttal round" --> BULL & BEAR
    SKEP --> JUDGE
    JUDGE --> CITE

    EV --> QUANT --> FC
    CITE --> FC --> RISK
    RISK --> EXP --> COMP --> UI
    UI -- "latest run" --> VOICE

    classDef llm fill:#EDE8FA,stroke:#4A2EA3,color:#1A2130
    classDef code fill:#FFFFFF,stroke:#5C6573,color:#1A2130
    classDef user fill:#E6F2EF,stroke:#00806A,color:#1A2130
```

Violet boxes are AI agents (model in italics). White boxes are plain code, so the parts that decide what
counts as evidence, the final probability and the risk limits cannot be talked into anything. Tips are
always wrapped as untrusted data, never read as instructions. If Groq is busy, a debate agent falls back
to Gemini. Results stream to the browser as NDJSON.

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
