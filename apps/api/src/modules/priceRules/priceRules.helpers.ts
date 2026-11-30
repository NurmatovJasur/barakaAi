import { Decimal } from '../../utils/decimal';

/** Hard cap on rules per user to keep manual checks cheap. */
export const MAX_RULES_PER_USER = 50;

/** Offers whose lastUpdated is older than this are STALE and never trigger a rule. */
export function staleCutoff(now: Date, staleHours: number): Date {
  return new Date(now.getTime() - staleHours * 3_600_000);
}

/** A rule matches when the best price is known and is at or below the target. */
export function isMatched(
  bestPrice: { toString(): string } | null | undefined,
  targetPrice: { toString(): string },
): boolean {
  if (bestPrice == null) return false;
  return new Decimal(bestPrice.toString()).lte(new Decimal(targetPrice.toString()));
}

/** Cheapest price among offers, or null when there are none. */
export function cheapest<T extends { price: { toString(): string } }>(offers: T[]): T | null {
  let best: T | null = null;
  for (const o of offers) {
    if (!best || new Decimal(o.price.toString()).lt(new Decimal(best.price.toString()))) best = o;
  }
  return best;
}
