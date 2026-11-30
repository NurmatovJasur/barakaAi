import { Router } from 'express';
import { parse } from '../../utils/http';
import { PricesService, priceBoardQuerySchema } from './prices.service';

/** Live price board. Mounted at /api/prices; auth is applied by the parent router. */
export function pricesRouter(): Router {
  const r = Router();
  const service = new PricesService();

  r.get('/', async (req, res) => {
    const q = parse(priceBoardQuerySchema, req.query);
    res.json(await service.list(q));
  });

  r.get('/suppliers-summary', async (_req, res) => {
    res.json(await service.suppliersSummary());
  });

  return r;
}
