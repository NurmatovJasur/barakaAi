import { describe, expect, it } from 'vitest';
import {
  backtestMape,
  bucketWeekly,
  forecastDemand,
  holtForecast,
  overstockRisk,
  recommendQuantity,
  shortageRisk,
  trendOf,
  weekStartOf,
  type Observation,
} from './forecast.model';

const DAY = 86_400_000;
// Wednesday
const NOW = new Date('2026-10-28T12:00:00Z');

/** One observation per week, oldest first, ending in the current week. */
const weekly = (qs: number[]): Observation[] =>
  qs.map((q, i) => ({ date: new Date(NOW.getTime() - (qs.length - 1 - i) * 7 * DAY), quantity: q }));

describe('weekStartOf', () => {
  it('returns Monday 00:00 UTC', () => {
    expect(weekStartOf(NOW).toISOString()).toBe('2026-10-26T00:00:00.000Z');
    expect(weekStartOf(new Date('2026-11-01T23:00:00Z')).toISOString()).toBe('2026-10-26T00:00:00.000Z');
    expect(weekStartOf(new Date('2026-10-26T00:00:00Z')).toISOString()).toBe('2026-10-26T00:00:00.000Z');
  });
});

describe('bucketWeekly', () => {
  it('sums by week and fills gaps with 0 up to now', () => {
    const obs: Observation[] = [
      { date: new Date('2026-10-05T10:00:00Z'), quantity: 10 },
      { date: new Date('2026-10-07T10:00:00Z'), quantity: 5 },
      { date: new Date('2026-10-19T10:00:00Z'), quantity: 20 },
    ];
    expect(bucketWeekly(obs, NOW)).toEqual([
      { weekStart: '2026-10-05', quantity: 15 },
      { weekStart: '2026-10-12', quantity: 0 },
      { weekStart: '2026-10-19', quantity: 20 },
      { weekStart: '2026-10-26', quantity: 0 },
    ]);
  });

  it('ignores future and non-positive quantities; empty input → []', () => {
    expect(bucketWeekly([], NOW)).toEqual([]);
    expect(bucketWeekly([{ date: new Date('2027-01-01'), quantity: 5 }, { date: NOW, quantity: 0 }], NOW)).toEqual([]);
  });
});

describe('holtForecast', () => {
  it('extrapolates a perfect linear series exactly', () => {
    const f = holtForecast([10, 20, 30, 40, 50], 2);
    expect(f[0]).toBeCloseTo(60, 6);
    expect(f[1]).toBeCloseTo(70, 6);
  });

  it('is flat on a constant series', () => {
    expect(holtForecast([7, 7, 7, 7], 3)).toEqual([7, 7, 7]);
  });

  it('never goes negative', () => {
    const f = holtForecast([100, 80, 60, 40, 20, 5], 4);
    expect(f.every((v) => v >= 0)).toBe(true);
    expect(f[3]).toBe(0);
  });
});

describe('trendOf', () => {
  it('uses a ±10% band', () => {
    expect(trendOf(111, 100)).toBe('up');
    expect(trendOf(110, 100)).toBe('flat');
    expect(trendOf(90, 100)).toBe('flat');
    expect(trendOf(89, 100)).toBe('down');
    expect(trendOf(5, 0)).toBe('up');
    expect(trendOf(0, 0)).toBe('flat');
  });
});

describe('backtestMape', () => {
  it('is 0 for a perfectly linear series', () => {
    expect(backtestMape([10, 20, 30, 40, 50, 60, 70, 80])).toBe(0);
  });
  it('is null when the backtest window has no demand', () => {
    expect(backtestMape([10, 10, 10, 10, 10, 0, 0, 0])).toBeNull();
  });
});

describe('forecastDemand', () => {
  it('returns no forecast with fewer than 6 weekly points', () => {
    const r = forecastDemand(weekly([10, 12, 11, 13, 12]), NOW);
    expect(r.history).toHaveLength(5);
    expect(r.forecast7d).toBeNull();
    expect(r.forecast30d).toBeNull();
    expect(r.forecast).toEqual([]);
    expect(r.confidence).toBeNull();
    expect(r.dataSufficient).toBe(true);
  });

  it('forecasts a stable series as flat with 7d ≈ weekly level and 30d ≈ 30/7 weeks', () => {
    const r = forecastDemand(weekly([20, 20, 20, 20, 20, 20]), NOW);
    expect(r.forecast7d).toBe(20);
    expect(r.forecast30d).toBeCloseTo((20 * 4 * 30) / 28, 1);
    expect(r.trend).toBe('flat');
    expect(r.forecast).toHaveLength(4);
    expect(r.forecast[0].weekStart).toBe('2026-11-02');
    expect(r.confidence).toBeNull(); // < 8 points
  });

  it('detects growth and computes confidence with ≥ 8 points', () => {
    const r = forecastDemand(weekly([10, 15, 20, 25, 30, 35, 40, 45]), NOW);
    expect(r.trend).toBe('up');
    expect(r.forecast7d).toBeCloseTo(50, 0);
    expect(r.confidence).toEqual({ mape: 0, label: 'высокая' });
  });

  it('detects decline', () => {
    const r = forecastDemand(weekly([60, 55, 50, 45, 40, 35, 30, 25]), NOW);
    expect(r.trend).toBe('down');
    expect(r.forecast7d).toBeCloseTo(20, 0);
  });

  it('marks sparse data as insufficient', () => {
    const r = forecastDemand(weekly([10, 0, 0, 12, 0, 0, 9, 0]), NOW);
    expect(r.nonZeroWeeks).toBe(3);
    expect(r.dataSufficient).toBe(false);
  });

  it('handles no data', () => {
    const r = forecastDemand([], NOW);
    expect(r.history).toEqual([]);
    expect(r.forecast7d).toBeNull();
    expect(r.dataSufficient).toBe(false);
    expect(r.avgWeekly).toBe(0);
  });
});

describe('risks', () => {
  it('shortage risk', () => {
    expect(shortageRisk('up', 130, 100)).toBe('high');
    expect(shortageRisk('up', 115, 100)).toBe('medium');
    expect(shortageRisk('flat', 112, 100)).toBe('medium');
    expect(shortageRisk('flat', 100, 100)).toBe('low');
    expect(shortageRisk('up', null, 100)).toBe('low');
  });
  it('overstock risk', () => {
    expect(overstockRisk('down', 70, 100)).toBe('high');
    expect(overstockRisk('down', 85, 100)).toBe('medium');
    expect(overstockRisk('flat', 88, 100)).toBe('medium');
    expect(overstockRisk('flat', 100, 100)).toBe('low');
    expect(overstockRisk('down', 0, 0)).toBe('low');
  });
});

describe('recommendQuantity', () => {
  it('rounds up and respects the smallest MOQ', () => {
    expect(recommendQuantity(12.3, [5, 10])).toBe(13);
    expect(recommendQuantity(3.2, [25, 10])).toBe(10);
    expect(recommendQuantity(12, [])).toBeNull();
    expect(recommendQuantity(null, [5])).toBeNull();
    expect(recommendQuantity(0, [5])).toBeNull();
  });
});
