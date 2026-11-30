/** Sets Product.imageUrl from PRODUCT_PHOTOS without reseeding (keeps users, baskets, purchases). */
import { PrismaClient } from '@prisma/client';
import { PRODUCT_PHOTOS } from '@smp/shared';

const prisma = new PrismaClient();
let n = 0;
for (const [name, photo] of Object.entries(PRODUCT_PHOTOS)) {
  n += (await prisma.product.updateMany({ where: { name }, data: { imageUrl: photo.url } })).count;
}
console.log(`updated ${n} products`);
await prisma.$disconnect();
