/**
 * Demand forecasting — pure math, no DB.
 *
 * Method (explainable on purpose): purchased quantity of one product is bucketed into weekly totals
 * (Monday 00:00 UTC weeks; missing weeks are filled with 0 from the first purchase week up to the
 * current week), then forecast with Holt's linear exponential smoothing (level + trend).
 * Forecasts are clamped at 0 — demand is never negative.
 */

const DAY = 86_400_000;
const WEEK = 7 * DAY;

export const HOLT_ALPHA = 0.5;
export const HOLT_BETA = 0.3;
/** Forecasts (7d / 30d) need at least this many weekly points. */
export const MIN_POINTS_FOR_FORECAST = 6;
/** Backtest confidence needs at least this many weekly points. */
export const MIN_POINTS_FOR_CONFIDENCE = 8;
/** Data is "sufficient" when at least this many weeks had a purchase. */
export const MIN_NONZERO_WEEKS = 4;
/** Number of last points used for the backtest. */
export const BACKTEST_POINTS = 3;
/** ±10% band around the recent average for the trend label. */
export const TREND_BAND = 0.1;
const FORECAST_WEEKS = 4;

export type Trend = 'up' | 'down' | 'flat';
export type RiskLevel = 'high' | 'medium' | 'low';

export interface Observation {
  date: Date;
  quantity: number;
}

export interface WeeklyPoint {
  /** ISO date (YYYY-MM-DD) of the Monday that starts the week, UTC. */
  weekStart: string;
  quantity: number;
}

export interface Confidence {
  /** Weighted MAPE of one-step-ahead backtest, percent. */
  mape: number;
  label: 'высокая' | 'средняя' | 'низкая';
}

export interface ForecastResult {
  history: WeeklyPoint[];
  /** Next weeks after the current one (1..4). Empty when there is not enough history. */
  forecast: WeeklyPoint[];
  forecast7d: number | null;
  forecast30d: number | null;
  trend: Trend;
  confidence: Confidence | null;
  dataSufficient: boolean;
  /** Mean weekly quantity across the whole history (zero weeks included). */
  avgWeekly: number;
  /** Mean of the last 4 weekly points (or fewer if history is shorter). */
  recentAvg: number;
  nonZeroWeeks: number;
}

const round = (v: number, digits = 1) => {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
};

/** Monday 00:00 UTC of the week containing `d`. */
export function weekStartOf(d: Date): Date {
  const day = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const shift = (day.getUTCDay() + 6) % 7; // Monday → 0, Sunday → 6
  return new Date(day.getTime() - shift * DAY);
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Weekly totals from the first observation's week to the week of `now`, zero-filled. */
export function bucketWeekly(observations: Observation[], now: Date): WeeklyPoint[] {
  const valid = observations.filter((o) => Number.isFinite(o.quantity) && o.quantity > 0 && o.date <= now);
  if (valid.length === 0) return [];
  const first = weekStartOf(new Date(Math.min(...valid.map((o) => o.date.getTime()))));
  const last = weekStartOf(now);
  const totals = new Map<number, number>();
  for (const o of valid) {
    const k = weekStartOf(o.date).getTime();
    totals.set(k, (totals.get(k) ?? 0) + o.quantity);
  }
  const out: WeeklyPoint[] = [];
  for (let t = first.getTime(); t <= last.getTime(); t += WEEK) {
    out.push({ weekStart: iso(new Date(t)), quantity: round(totals.get(t) ?? 0, 3) });
  }
  return out;
}

/**
 * Holt's linear exponential smoothing. Returns h-step-ahead forecasts (h = 1..horizon), clamped at 0.
 * Initialisation: level = y0, trend = y1 − y0.
 */
export function holtForecast(series: number[], horizon: number, alpha = HOLT_ALPHA, beta = HOLT_BETA): number[] {
  if (series.length === 0 || horizon <= 0) return [];
  let level = series[0];
  let trend = series.length > 1 ? series[1] - series[0] : 0;
  for (let t = 1; t < series.length; t++) {
    const prevLevel = level;
    level = alpha * series[t] + (1 - alpha) * (level + trend);
    trend = beta * (level - prevLevel) + (1 - beta) * trend;
  }
  return Array.from({ length: horizon }, (_, i) => Math.max(0, level + (i + 1) * trend));
}

/**
 * One-step-ahead backtest on the last `points` values: fit on y[0..i-1], predict y[i].
 * Error is the weighted MAPE Σ|err| / Σ actual × 100 — robust to weeks with zero purchases
 * (plain MAPE divides by zero there). Null when the actuals sum to 0.
 */
export function backtestMape(series: number[], points = BACKTEST_POINTS): number | null {
  if (series.length < points + 2) return null;
  let absErr = 0;
  let actual = 0;
  for (let i = series.length - points; i < series.length; i++) {
    const [pred] = holtForecast(series.slice(0, i), 1);
    absErr += Math.abs(series[i] - pred);
    actual += Math.abs(series[i]);
  }
  if (actual === 0) return null;
  return round((absErr / actual) * 100, 1);
}

export function confidenceLabel(mape: number): Confidence['label'] {
  if (mape <= 20) return 'высокая';
  if (mape <= 40) return 'средняя';
  return 'низкая';
}

/** 'up' / 'down' when `next` is outside ±10% of `base`; 'flat' otherwise. */
export function trendOf(next: number, base: number): Trend {
  if (base <= 0) return next > 0 ? 'up' : 'flat';
  if (next > base * (1 + TREND_BAND)) return 'up';
  if (next < base * (1 - TREND_BAND)) return 'down';
  return 'flat';
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function forecastDemand(observations: Observation[], now: Date): ForecastResult {
  const history = bucketWeekly(observations, now);
  const ys = history.map((p) => p.quantity);
  const nonZeroWeeks = ys.filter((y) => y > 0).length;
  const recentAvg = mean(ys.slice(-4));
  const base: ForecastResult = {
    history,
    forecast: [],
    forecast7d: null,
    forecast30d: null,
    trend: 'flat',
    confidence: null,
    dataSufficient: nonZeroWeeks >= MIN_NONZERO_WEEKS,
    avgWeekly: round(mean(ys)),
    recentAvg: round(recentAvg),
    nonZeroWeeks,
  };
  if (ys.length < MIN_POINTS_FOR_FORECAST) return base;

  const weeks = holtForecast(ys, FORECAST_WEEKS);
  const lastWeek = weekStartOf(now).getTime();
  const forecast = weeks.map((q, i) => ({ weekStart: iso(new Date(lastWeek + (i + 1) * WEEK)), quantity: round(q) }));
  const forecast7d = round(weeks[0]);
  // 30 days ≈ 4 forecast weeks scaled by 30/28.
  const forecast30d = round((weeks.reduce((a, b) => a + b, 0) * 30) / 28);
  // Trend: mean of the 4 forecast weeks vs mean of the last 4 actual weeks.
  const trend = trendOf(mean(weeks), recentAvg);

  let confidence: Confidence | null = null;
  if (ys.length >= MIN_POINTS_FOR_CONFIDENCE) {
    const mape = backtestMape(ys);
    if (mape != null) confidence = { mape, label: confidenceLabel(mape) };
  }
  return { ...base, forecast, forecast7d, forecast30d, trend, confidence };
}

/**
 * Shortage risk (stock may run out because demand is growing):
 *  - high:   trend is 'up' AND forecast7d > recentAvg × 1.2
 *  - medium: trend is 'up' OR  forecast7d > recentAvg × 1.1
 *  - low:    otherwise, or no forecast
 * recentAvg = mean of the last 4 weekly points.
 */
export function shortageRisk(trend: Trend, forecast7d: number | null, recentAvg: number): RiskLevel {
  if (forecast7d == null) return 'low';
  if (trend === 'up' && forecast7d > recentAvg * 1.2) return 'high';
  if (trend === 'up' || forecast7d > recentAvg * 1.1) return 'medium';
  return 'low';
}

/**
 * Overstock risk (buying the usual amount may leave stock unsold because demand is falling):
 *  - high:   trend is 'down' AND forecast7d < recentAvg × 0.8
 *  - medium: trend is 'down' OR  forecast7d < recentAvg × 0.9
 *  - low:    otherwise, no forecast, or recentAvg = 0
 */
export function overstockRisk(trend: Trend, forecast7d: number | null, recentAvg: number): RiskLevel {
  if (forecast7d == null || recentAvg <= 0) return 'low';
  if (trend === 'down' && forecast7d < recentAvg * 0.8) return 'high';
  if (trend === 'down' || forecast7d < recentAvg * 0.9) return 'medium';
  return 'low';
}

/**
 * Recommended order: forecast7d rounded up to a whole unit, and never below the smallest
 * minimum order quantity of the usable offers. Null without offers or without a positive forecast.
 */
export function recommendQuantity(forecast7d: number | null, minOrderQuantities: number[]): number | null {
  if (forecast7d == null || forecast7d <= 0 || minOrderQuantities.length === 0) return null;
  const moq = Math.min(...minOrderQuantities);
  return Math.max(Math.ceil(forecast7d), Math.ceil(moq));
}
