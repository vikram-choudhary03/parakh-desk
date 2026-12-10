export interface Point {
  date: string;
  close: number;
}

/** Keep only dates present in both series, in date order. */
export function align(a: Point[], b: Point[]): { dates: string[]; a: number[]; b: number[] } {
  const mb = new Map(b.map((p) => [p.date, p.close]));
  const dates: string[] = [];
  const xa: number[] = [];
  const xb: number[] = [];
  for (const p of [...a].sort((x, y) => x.date.localeCompare(y.date))) {
    const v = mb.get(p.date);
    if (v != null && p.close > 0 && v > 0) {
      dates.push(p.date);
      xa.push(p.close);
      xb.push(v);
    }
  }
  return { dates, a: xa, b: xb };
}

export function dailyReturns(closes: number[]): number[] {
  const r: number[] = [];
  for (let i = 1; i < closes.length; i++) r.push(closes[i] / closes[i - 1] - 1);
  return r;
}

export function mean(xs: number[]): number {
  return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0;
}

export function stdev(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
}

export function annualVol(closes: number[]): number {
  return stdev(dailyReturns(closes)) * Math.sqrt(252);
}

export function betaCorr(stock: number[], index: number[]): { beta: number; correlation: number } {
  const rs = dailyReturns(stock);
  const ri = dailyReturns(index);
  const n = Math.min(rs.length, ri.length);
  if (n < 10) return { beta: 1, correlation: 0 };
  const a = rs.slice(-n);
  const b = ri.slice(-n);
  const ma = mean(a);
  const mb = mean(b);
  let cov = 0;
  let va = 0;
  let vb = 0;
  for (let i = 0; i < n; i++) {
    cov += (a[i] - ma) * (b[i] - mb);
    va += (a[i] - ma) ** 2;
    vb += (b[i] - mb) ** 2;
  }
  return { beta: vb ? cov / vb : 1, correlation: va && vb ? cov / Math.sqrt(va * vb) : 0 };
}

/** Largest peak-to-trough fall of a value path, as a positive fraction. */
export function maxDrawdown(values: number[]): number {
  let peak = -Infinity;
  let mdd = 0;
  for (const v of values) {
    peak = Math.max(peak, v);
    if (peak > 0) mdd = Math.max(mdd, 1 - v / peak);
  }
  return mdd;
}

export function clip(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

export function round(x: number, dp = 2): number {
  const f = 10 ** dp;
  return Math.round(x * f) / f;
}
