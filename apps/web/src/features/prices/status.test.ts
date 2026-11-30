import { describe, expect, it } from 'vitest';
import { boardStatus } from './status';

const base = {
  availabilityStatus: 'AVAILABLE' as const,
  availableQuantity: '100',
  dataQualityStatus: 'VALID' as const,
  expiresAt: null,
  freshness: 'FRESH' as const,
};
const now = new Date('2026-10-31T12:00:00Z');

describe('boardStatus', () => {
  it('fresh usable offer is actual', () => {
    expect(boardStatus(base, now).label).toBe('Актуально');
  });
  it('out of stock wins over everything', () => {
    expect(boardStatus({ ...base, availabilityStatus: 'OUT_OF_STOCK', freshness: 'STALE' }, now).label).toBe('Нет в наличии');
  });
  it('zero available quantity is out of stock', () => {
    expect(boardStatus({ ...base, availableQuantity: '0' }, now).label).toBe('Нет в наличии');
  });
  it('past expiresAt is expired', () => {
    expect(boardStatus({ ...base, expiresAt: '2026-10-30T00:00:00Z' }, now).label).toBe('Истекло');
  });
  it('stale price is marked', () => {
    expect(boardStatus({ ...base, freshness: 'STALE' }, now).label).toBe('Устарело');
  });
});
