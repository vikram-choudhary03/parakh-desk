"use client";

import { useState } from "react";
import { Building2, CheckCircle2, PieChart, Scissors, TrendingDown, Wallet } from "lucide-react";
import type { LimitCheck, Portfolio, StressResult } from "@/lib/types";
import { UNIVERSE } from "@/lib/data/universe";
import { formatINR } from "@/lib/i18n";
import { Explained, Term } from "./Term";
import { useT } from "./LangContext";

const PRESETS = [15_000, 100_000, 1_000_000];
type RuleKey = "stock" | "sector" | "cash" | "drawdown";
const RULE_ICON = { stock: PieChart, sector: Building2, cash: Wallet, drawdown: TrendingDown } as const;

function ruleKey(c: LimitCheck): RuleKey {
  if (/sector/i.test(c.rule)) return "sector";
  if (/cash/i.test(c.rule)) return "cash";
  if (/stock/i.test(c.rule)) return "stock";
  return "drawdown";
}
const fromPct = (text?: string) => {
  const m = text?.match(/from\s+(?:up to\s+)?(\d+(?:\.\d+)?)\s*%/i);
  return m ? Number(m[1]) / 100 : undefined;
};

function AmountPicker({ amount, onAmount }: { amount: number; onAmount: (n: number) => void }) {
  const { t, lang } = useT();
  const custom = !PRESETS.includes(amount);
  const [draft, setDraft] = useState(custom ? String(amount) : "");
  const [editing, setEditing] = useState(custom);
  return (
    <fieldset>
      <legend className="text-[14px] font-semibold text-ink-2" lang={lang === "hi" ? "hi" : undefined}>
        {t.b.pf.howMuch}
      </legend>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={amount === p && !editing}
            onClick={() => {
              setEditing(false);
              onAmount(p);
            }}
            className="press num inline-flex min-h-[44px] items-center rounded-full border border-rule bg-leaf px-4 text-[15px] font-semibold text-ink hover:border-ink-2/50 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper"
          >
            {formatINR(p, lang)}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={editing}
          onClick={() => setEditing(true)}
          className="press inline-flex min-h-[44px] items-center rounded-full border border-rule bg-leaf px-4 text-[15px] font-semibold text-ink hover:border-ink-2/50 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper"
        >
          {t.b.pf.custom}
        </button>
        {editing && (
          <label className="fade-in inline-flex h-11 items-center rounded-full border border-stamp bg-leaf pl-4 pr-1">
            <span className="sr-only">{t.b.pf.customLabel}</span>
            <span className="text-[15px] font-semibold text-pencil">₹</span>
            <input
              autoFocus
              inputMode="numeric"
              value={draft}
              onChange={(e) => {
                const v = e.target.value.replace(/[^\d]/g, "").slice(0, 9);
                setDraft(v);
                const n = Number(v);
                if (n >= 1000) onAmount(n);
              }}
              placeholder="50000"
              className="num w-[120px] bg-transparent px-1.5 text-[15px] font-semibold text-ink outline-none"
            />
          </label>
        )}
      </div>
    </fieldset>
  );
}

export function PortfolioPanel({
  portfolio,
  stress,
  amount,
  onAmount,
}: {
  portfolio: Portfolio;
  stress: StressResult[];
  amount: number;
  onAmount: (n: number) => void;
}) {
  const { t, lang } = useT();
  const hi = lang === "hi" ? "hi" : undefined;
  const k = amount / portfolio.capital;
  const money = (rupees: number) => formatINR(Math.round(rupees * k), lang);
  const nameOf = (tk: keyof typeof UNIVERSE) => (lang === "hi" ? UNIVERSE[tk].nameHi : UNIVERSE[tk].name);
  const positions = [...portfolio.positions].sort((a, b) => b.weight - a.weight);
  const held = positions.filter((p) => p.weight > 0);
  const cashPct = portfolio.cash / portfolio.capital;
  // One hue per stock, fixed by the order the stocks were picked (not by size), shared by the bar
  // and the list. Validated categorical set; teal and rust stay reserved for "better / worse".
  // Yellow and pink are light, so their labels use dark text.
  const HUES = [
    { bg: "#1b64be", ink: "#fff" },
    { bg: "#ee7fac", ink: "var(--ink)" },
    { bg: "#f2a600", ink: "var(--ink)" },
    { bg: "#6a4ce2", ink: "#fff" },
    { bg: "#c93536", ink: "#fff" },
  ];
  const pickOrder = portfolio.positions.map((p) => p.ticker as string);
  const hueOf = (tk: string) => HUES[Math.max(0, pickOrder.indexOf(tk)) % HUES.length];
  const segs = [
    ...held.map((p) => ({ key: p.ticker, label: nameOf(p.ticker), short: p.ticker, w: p.weight, hue: hueOf(p.ticker) })),
    { key: "cash", label: t.cash, short: t.cash, w: cashPct, hue: null },
  ];
  const scenarios = stress.filter((s) => s.scenario !== "VAR_95");
  const bad = stress.find((s) => s.scenario === "VAR_95");

  return (
    <section aria-labelledby="pf-title" className="py-8">
      <h2 id="pf-title" className="text-h3 font-semibold text-ink" lang={hi}>
        {t.b.pf.title}
      </h2>
      <p className="mt-1 max-w-[62ch] text-[14px] leading-[21px] text-pencil" lang={hi}>
        <Explained text={t.b.pf.body} />
      </p>

      <div className="mt-5">
        <AmountPicker amount={amount} onAmount={onAmount} />
      </div>

      {/* Where the money goes */}
      <div className="mt-7">
        <h3 className="text-h4 font-semibold text-ink" lang={hi}>
          {t.b.pf.whereGoes(formatINR(amount, lang))}
        </h3>
        <div className="mt-3 flex h-10 w-full overflow-hidden rounded-[var(--r-control)] border border-rule bg-leaf" role="img" aria-label={segs.map((s) => `${s.label} ${Math.round(s.w * 100)}%`).join(", ")}>
          {segs.map((s) => (
            <div
              key={s.key}
              className={`${s.hue ? "" : "static"} relative flex h-full min-w-[3px] items-center overflow-hidden border-r-2 border-leaf last:border-r-0`}
              style={{ width: `${Math.max(s.w * 100, 0.4)}%`, ...(s.hue ? { backgroundColor: s.hue.bg } : {}) }}
            >
              {(s.w >= 0.3 || (s.key !== "cash" && s.w >= 0.08)) && (
                <span className="num truncate px-2 text-[12.5px] font-semibold" style={{ color: s.hue ? s.hue.ink : "var(--ink-2)" }} lang={hi}>
                  {s.w >= 0.3 ? s.label : s.short} {Math.round(s.w * 100)}%
                </span>
              )}
            </div>
          ))}
        </div>

        <ul className="mt-4 space-y-2.5">
          {positions.map((p) => {
            const capped = p.capped && /cut back/i.test(p.capped);
            const note = p.weight <= 0 ? t.b.pf.notPicked : capped || p.weight >= 0.149 ? t.b.pf.mostAllowed : p.weight < 0.05 ? t.b.pf.small : "";
            return (
              <li key={p.ticker} className="flex items-start gap-3 text-[15px] leading-[22px]">
                <span
                  aria-hidden
                  className={`mt-[5px] h-3 w-3 shrink-0 rounded-[2px] ${p.weight <= 0 ? "border border-rule" : ""}`}
                  style={p.weight > 0 ? { backgroundColor: hueOf(p.ticker).bg } : undefined}
                />
                <span lang={hi}>
                  <span className="font-semibold text-ink">{nameOf(p.ticker)}</span>
                  <span className="num font-semibold text-ink"> · {money(p.rupees)}</span>
                  <span className="text-pencil">
                    {" "}
                    ({Math.round(p.weight * 100)}%{note ? `, ${note}` : ""})
                  </span>
                </span>
              </li>
            );
          })}
          <li className="flex items-start gap-3 text-[15px] leading-[22px]">
            <span aria-hidden className="static mt-[5px] h-3 w-3 shrink-0 rounded-[2px] border border-rule" />
            <span lang={hi}>
              <Term id="cash">
                <span className="font-semibold text-ink">{t.cash}</span>
              </Term>
              <span className="num font-semibold text-ink"> · {money(portfolio.cash)}</span>
              <span className="text-pencil"> ({Math.round(cashPct * 100)}%). {t.b.pf.cashNote}</span>
            </span>
          </li>
        </ul>

        {cashPct > 0.5 && (
          <div className="mt-4 max-w-[62ch] rounded-[var(--r-control)] bg-leaf px-4 py-3 shadow-[0_0_0_1px_var(--rule)]">
            <div className="text-[14px] font-semibold text-ink" lang={hi}>
              {t.b.pf.whyCashTitle}
            </div>
            <p className="mt-0.5 text-[14px] leading-[21px] text-ink-2" lang={hi}>
              {t.b.pf.whyCash}
            </p>
          </div>
        )}
      </div>

      {/* Safety rules */}
      <div className="mt-9">
        <h3 className="text-h4 font-semibold text-ink" lang={hi}>
          {t.b.pf.rulesTitle}
        </h3>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {portfolio.checks.map((c) => {
            const key = ruleKey(c);
            const Icon = RULE_ICON[key];
            const cut = !!c.action || !c.ok;
            const cutRows =
              key === "stock"
                ? portfolio.positions
                    .filter((p) => p.capped && fromPct(p.capped) !== undefined)
                    .map((p) => `${nameOf(p.ticker)}: ${t.b.pf.cutFrom(money(fromPct(p.capped)! * portfolio.capital), money(p.rupees))}`)
                : [];
            return (
              <li key={c.rule} className={`flex gap-3 rounded-[var(--r-float)] border px-4 py-3.5 ${cut ? "border-margin/25 bg-margin-wash" : "border-rule bg-leaf"}`}>
                <Icon size={20} aria-hidden className="mt-0.5 shrink-0 text-ink-2" />
                <div className="min-w-0 flex-1" lang={hi}>
                  <div className="text-[15px] font-semibold leading-[21px] text-ink">
                    <Explained text={t.b.pf.rules[key].rule} />
                  </div>
                  <div className="mt-0.5 text-[13.5px] leading-[20px] text-pencil">{t.b.pf.rules[key].why}</div>
                  <div className={`mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold ${cut ? "text-margin" : "text-up-text"}`}>
                    {cut ? <Scissors size={14} aria-hidden /> : <CheckCircle2 size={14} aria-hidden />}
                    {cut ? t.b.pf.cut : t.b.pf.kept}
                  </div>
                  {cutRows.length > 0 ? (
                    <ul className="mt-1 space-y-0.5">
                      {cutRows.map((r) => (
                        <li key={r} className="num text-[13px] leading-[19px] text-ink-2">
                          {r}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    c.action && lang === "en" && <p className="mt-1 text-[13px] leading-[19px] text-ink-2">{c.action}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* What if */}
      <div className="mt-9">
        <h3 className="text-h4 font-semibold text-ink" lang={hi}>
          {t.b.pf.whatIfTitle}
        </h3>
        <p className="mt-0.5 text-[14px] leading-[21px] text-pencil" lang={hi}>
          <Term id="stress">{lang === "hi" ? "स्ट्रेस टेस्ट" : "Stress tests"}</Term>: {t.b.pf.whatIfBody}
        </p>
        <ul className="mt-3 grid gap-3 md:grid-cols-3">
          {scenarios.map((s) => {
            const copy = t.b.pf.scenarios[s.scenario];
            const after = portfolio.capital + s.pnlRupees;
            const delta = money(Math.abs(s.pnlRupees));
            return (
              <li key={s.scenario} className={`rounded-[var(--r-float)] border bg-leaf px-4 py-3.5 ${s.eventInFeed ? "border-stamp/40" : "border-rule"}`}>
                {s.eventInFeed && (
                  <span className="mb-1.5 inline-block rounded-[3px] bg-stamp-wash px-1.5 py-0.5 text-[11.5px] font-semibold text-stamp" lang={hi}>
                    {t.b.pf.happened}
                  </span>
                )}
                <div className="text-[15px] font-semibold leading-[21px] text-ink" lang={hi}>
                  <Explained text={copy.title} />
                </div>
                <p className="num mt-2 text-[17px] font-semibold leading-[23px] text-ink">
                  {money(portfolio.capital)} <span className="text-pencil">→</span> {money(after)}
                </p>
                <p className={`text-[13.5px] font-semibold ${s.pnlRupees < 0 ? "text-down-text" : "text-up-text"}`} lang={hi}>
                  ({s.pnlRupees < 0 ? t.b.pf.lose(delta) : t.b.pf.gain(delta)})
                </p>
                <p className="mt-2 text-[13.5px] leading-[20px] text-pencil" lang={hi}>
                  <Explained text={copy.why} />
                  {cashPct > 0.5 && s.pnlRupees < 0 ? ` ${t.b.pf.mostlyCashWhy}` : ""}
                </p>
              </li>
            );
          })}
        </ul>
        {bad && (
          <p className="mt-4 max-w-[66ch] text-[15px] leading-[23px] text-ink" lang={hi}>
            <span className="font-semibold">{t.b.pf.badDay(money(Math.abs(bad.pnlRupees)))}</span>
          </p>
        )}
      </div>
    </section>
  );
}
