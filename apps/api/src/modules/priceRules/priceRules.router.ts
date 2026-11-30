import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { parse, userId, uuidParam } from '../../utils/http';
import { priceRulesService as svc } from './priceRules.service';

const targetPrice = z.coerce
  .number({ invalid_type_error: 'Укажите целевую цену' })
  .positive('Целевая цена должна быть больше нуля')
  .max(100_000_000, 'Целевая цена не может превышать 100 000 000 сум');

const createSchema = z.object({
  productId: z.string().uuid('Выберите товар'),
  supplierId: z.string().uuid('Некорректный поставщик').nullable().default(null),
  targetPrice,
});

const updateSchema = z
  .object({ active: z.boolean().optional(), targetPrice: targetPrice.optional() })
  .refine((v) => v.active !== undefined || v.targetPrice !== undefined, {
    message: 'Нет изменений',
  });

/**
 * Price-drop rules. Mounted at /api/price-rules (behind requireAuth).
 * Checks run only on POST /check (button «Проверить сейчас») — there is no background job.
 */
export function priceRulesRouter(): Router {
  const r = Router();

  r.get('/', async (req: Request, res: Response) => {
    res.json(await svc.list(userId(req)));
  });

  r.post('/', async (req: Request, res: Response) => {
    res.status(201).json(await svc.create(userId(req), parse(createSchema, req.body)));
  });

  r.post('/check', async (req: Request, res: Response) => {
    res.json(await svc.check(userId(req)));
  });

  r.get('/triggers', async (req: Request, res: Response) => {
    res.json(await svc.triggers(userId(req)));
  });

  r.patch('/:id', async (req: Request, res: Response) => {
    res.json(await svc.update(userId(req), uuidParam(req), parse(updateSchema, req.body)));
  });

  r.delete('/:id', async (req: Request, res: Response) => {
    res.json(await svc.remove(userId(req), uuidParam(req)));
  });

  return r;
}
