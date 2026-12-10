// Shared contracts for Parakh. Every module builds against these types.

/** Quick picks shown on the home page. Any NSE-listed symbol can be researched. */
export const TICKERS = [
  "RELIANCE", "TCS", "INFY", "HDFCBANK", "ICICIBANK",
  "SBIN", "ITC", "BHARTIARTL", "SUNPHARMA", "MARUTI",
] as const;
/** An NSE symbol, upper case (e.g. "SBIN", "M&M", "BAJAJ-AUTO"). */
export type Ticker = string;
/** Shape of an NSE symbol: letters, digits, & and -, up to 20 characters. */
export const TICKER_RE = /^[A-Z0-9][A-Z0-9&-]{0,19}$/;

/** What the desk knows about a company before research: names, sector and lookup keys. */
export interface StockInfo {
  ticker: Ticker;
  name: string;
  /** Hindi name when the desk has one; otherwise the English name is shown. */
  nameHi?: string;
  sector: string;
  yahoo: string;
  newsQuery: string;
}
export type Scope = Ticker | "MACRO";

/** T1 exchange filing or regulator, T2 major news outlet, T3 social, anonymous or pasted. */
export type Tier = "T1" | "T2" | "T3";

export type AgentId =
  | "chief" | "scout" | "sentinel" | "verifier" | "quant"
  | "bull" | "bear" | "skeptic" | "judge"
  | "risk-officer" | "compliance" | "explainer" | "voice-host";

export type EvidenceKind =
  | "quote" | "price_stats" | "fundamentals" | "filing" | "corp_action"
  | "news" | "feed" | "search" | "macro";

export type EvidenceStatus = "admitted" | "unverified" | "quarantined";

export interface EvidenceItem {
  id: string; // "E1", "E2", ...
  ticker: Scope;
  kind: EvidenceKind;
  source: string; // human label, e.g. "NSE MCP · cm_get_stock_quote"
  url: string;
  fetchedAt: string; // ISO
  asOf?: string; // ISO, when the data itself is from
  tier: Tier;
  passages: string[]; // each <= 600 chars; numbers written as plain digits
  status: EvidenceStatus;
  origin: "live" | "snapshot" | "user";
}

export type ClaimedSource =
  | "regulator" | "exchange" | "major_news" | "social" | "anonymous" | "pasted_doc";

export interface ScanResult {
  flagged: boolean;
  reasons: string[];
  cleanText: string; // text with hidden/injected content removed
  hiddenText: string[]; // what was removed, shown to the user as plain text
}

export interface HypeResult {
  flagged: boolean;
  reasons: string[];
  clusterSize: number;
}

export type VerdictLabel = "CONFIRMED" | "NOT_FOUND" | "CONTRADICTED";

export interface VerifierVerdict {
  verdict: VerdictLabel;
  checked: string[]; // plain list of what was checked, shown in UI
  sources: { url: string; title: string; domain: string; tier: Tier }[];
  note: string;
}

export interface FeedItem {
  id: string;
  sessionId: string;
  addedAt: string;
  headline: string;
  body: string;
  url?: string;
  claimedSource: ClaimedSource;
  // filled by intake:
  tier?: Tier;
  scopes?: Scope[];
  serious?: boolean; // fraud / default / raid / auditor resignation etc.
  eventType?: string; // e.g. "rate_hike", "fraud_allegation", "results", "other"
  scan?: ScanResult;
  hype?: HypeResult;
  verification?: VerifierVerdict;
  status?: EvidenceStatus;
  statusReason?: string; // one plain sentence for the UI
  evidenceId?: string;
}

export interface AgentProfile {
  id: AgentId;
  name: string;
  title: string;
  description: string; // standing remit
  avatar: { seed: string; hue: number };
  provider: "gemini" | "groq" | "code";
  model: string; // provider model id, or "code"
  fallback?: { provider: "gemini" | "groq"; model: string };
  reasoning: "minimal" | "low" | "medium";
  tools: string[];
  access: { reads: string[]; writes: string[] };
  canChangeForecast: boolean;
  outputSchema: string | null;
  handoffTo: AgentId[];
  voice: "none" | "bolna";
  version: string; // content hash
  instructions: string; // markdown body
}

export type MemoKind =
  | "plan" | "request" | "result" | "claim_set" | "verdict"
  | "warning" | "diff" | "status" | "stage";

export type Stage = "gather" | "guard" | "debate" | "decide" | "explain" | "done";

export interface DeskMemo<P = unknown> {
  id: string;
  runId: string;
  from: AgentId;
  to: AgentId | "desk";
  kind: MemoKind;
  stage: Stage;
  ticker?: Ticker;
  text: string; // one plain-language line for the transcript
  payload?: P;
  evidenceIds: string[];
  replyTo?: string;
  expectsReply: boolean;
  at: string;
  usage?: { provider: string; model: string; inTok: number; outTok: number; ms: number; cached: boolean };
}

export type Stance = "bull" | "bear" | "neutral";

export type DropReason =
  | "unknown_id" | "quote_not_found" | "number_not_found" | "held_back_evidence";

export interface Claim {
  id: string;
  agent: AgentId;
  ticker: Ticker;
  stance: Stance;
  text: string;
  evidenceId: string;
  quote: string; // exact words from the cited passage
  valid?: boolean;
  dropReason?: DropReason;
}

export interface Forecast {
  ticker: Ticker;
  horizonDays: 20; // trading days ≈ 4 weeks
  benchmark: "NIFTY 50";
  baseRate: number; // 0..1, from code
  judgeAdjPts: number; // -15..+15 percentage points
  probability: number; // clip(base + adj, 0.2, 0.8)
  thesis: string;
  reasons: Claim[];
  risks: Claim[];
  createdAt: string;
  resolveOn: string;
  startPrices: { stock: number; index: number };
}

export interface Position {
  ticker: Ticker;
  sector: string;
  weight: number; // 0..1 of capital
  rupees: number;
  edge: number; // probability - 0.5
  vol: number; // annualised volatility 0..1
  capped?: string; // plain note if a limit cut it back
}

export interface LimitCheck {
  rule: string; // plain words
  why: string; // one-line reason for a first-time investor
  limit: number;
  value: number;
  ok: boolean;
  action?: string;
}

export interface Portfolio {
  capital: number; // 1_000_000
  cash: number;
  positions: Position[];
  sectorWeights: Record<string, number>;
  checks: LimitCheck[];
  histMaxDrawdown: number; // 0..1, of the sized portfolio over history
}

export type StressScenario = "NIFTY_-10" | "RBI_+50BPS" | "INR_-5" | "VAR_95";

export interface StressResult {
  scenario: StressScenario;
  label: string; // plain words
  pnlRupees: number;
  pnlPct: number;
  byTicker: { ticker: Ticker; pnlPct: number; driver: string }[];
  breach: boolean;
  assumptionNote: string;
  eventInFeed?: boolean;
}

export interface ForecastChange {
  ticker: Ticker;
  from: number;
  to: number;
  because: string;
  evidenceIds: string[];
  kind: "changed" | "unchanged_held_back" | "unchanged";
}

export interface ExplainText {
  en: string;
  hi: string;
}

/** One plain-language bullet, rewritten from a validated claim; keeps that claim's source. */
export interface BeginnerBullet {
  text: string;
  claimId: string;
  evidenceId: string;
}

/** What a first-time investor sees first for one stock. */
export interface BeginnerView {
  verdict: string; // one plain sentence
  why: BeginnerBullet[]; // at most 3
  risks: BeginnerBullet[]; // at most 2
  meansForYou: string; // 1–2 sentences, education only
  tipNote?: string; // one sentence about the tip, if any
}

export interface QuantStats {
  ticker: Ticker;
  baseRate: number;
  momentum20d: number; // stock minus index return, last 20 trading days
  vol: number; // annualised
  beta: number;
  correlation: number;
  lastClose: number;
  indexLastClose: number;
  windows: number;
}

export interface RunStats {
  llmCalls: number;
  cachedCalls: number;
  inTok: number;
  outTok: number;
  costUsd: number;
  ms: number;
}

export type SourceHealth = "live" | "snapshot" | "failed";

export interface RunResult {
  runId: string;
  sessionId: string;
  at: string;
  tickers: Ticker[];
  evidence: EvidenceItem[];
  feed: FeedItem[];
  quant: QuantStats[];
  forecasts: Forecast[];
  droppedClaims: Claim[];
  citationPassRate: number; // 0..1
  portfolio: Portfolio;
  stress: StressResult[];
  explain: {
    overall: ExplainText;
    perTicker: Partial<Record<Ticker, ExplainText>>;
    /** Structured beginner view per stock (optional: older results may not have it). */
    beginner?: Partial<Record<Ticker, { en: BeginnerView; hi: BeginnerView }>>;
  };
  changes?: ForecastChange[];
  whatIf?: { ticker: Ticker; probability: number; because: string; feedItemId: string }[];
  backtest: { brier: number; coinFlip: 0.25; windows: number };
  stats: RunStats;
  sourcesHealth: Record<string, SourceHealth>;
  memos: DeskMemo[];
  /** Names and sectors of the stocks in this run (optional: older results may not have it). */
  stocks?: StockInfo[];
}

/** NDJSON lines streamed by POST /api/analyze */
export type StreamEvent =
  | { type: "memo"; memo: DeskMemo }
  | { type: "stage"; stage: Stage }
  | { type: "result"; result: RunResult }
  | { type: "error"; message: string; retryInSec?: number };

export interface AnalyzeRequest {
  sessionId: string;
  tickers: Ticker[];
  feed: FeedItem[];
  refreshData?: boolean; // default false: re-use the session's frozen snapshot
}
