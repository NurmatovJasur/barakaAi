import { describe, expect, it } from 'vitest';
import { cheapest, isMatched, staleCutoff } from './priceRules.helpers';

describe('priceRules helpers', () => {
  it('staleCutoff subtracts hours', () => {
    const now = new Date('2026-01-02T00:00:00Z');
    expect(staleCutoff(now, 24).toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });

  it('isMatched compares decimals inclusively', () => {
    expect(isMatched('12300.00', '12300')).toBe(true);
    expect(isMatched('12300.01', '12300')).toBe(false);
    expect(isMatched('999', '1000')).toBe(true);
    expect(isMatched(null, '1000')).toBe(false);
  });

  it('cheapest picks the lowest price or null', () => {
    expect(cheapest([])).toBeNull();
    const r = cheapest([
      { id: 'a', price: '15000.00' },
      { id: 'b', price: '9000.50' },
      { id: 'c', price: '12000' },
    ]);
    expect(r?.id).toBe('b');
  });
});
