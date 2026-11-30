/**
 * Adds DEMO group buys to an existing database without touching other data.
 * Idempotent: does nothing if any demo group buy already exists.
 * Run from apps/api: npx dotenv -e ../../.env -- tsx scripts/seed-group-buys.ts
 */
import { PrismaClient } from '@prisma/client';
import { createDemoGroupBuys } from '../src/modules/groupBuy/groupBuy.demo';

const prisma = new PrismaClient();

try {
  const existing = await prisma.groupBuy.count({ where: { isDemo: true } });
  if (existing > 0) {
    console.log(`skipped: ${existing} demo group buys already exist`);
  } else {
    const created = await createDemoGroupBuys(prisma);
    console.log(`created ${created} demo group buys`);
  }
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
