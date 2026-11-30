import { Router } from 'express';
import { z } from 'zod';
import { parse, userId, uuidParam } from '../../utils/http';
import { groupBuyService as svc, MAX_SHARE } from './groupBuy.service';

const quantity = z.coerce
  .number({ invalid_type_error: 'Введите число' })
  .positive('Количество должно быть больше нуля')
  .max(MAX_SHARE, `Максимум ${MAX_SHARE.toLocaleString('ru-RU')}`)
  .refine((n) => Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-6, 'Не более 3 знаков после запятой');

const detailQuerySchema = z.object({ quantity: quantity.optional() });
const joinSchema = z.object({ quantity });

/** Mounted at /api/group-buys (auth already applied upstream). */
export function groupBuyRouter(): Router {
  const r = Router();

  r.get('/', async (req, res) => {
    res.json(await svc.list(userId(req)));
  });

  r.get('/:id', async (req, res) => {
    const q = parse(detailQuerySchema, req.query);
    res.json(await svc.get(userId(req), uuidParam(req), q.quantity));
  });

  r.post('/:id/join', async (req, res) => {
    const body = parse(joinSchema, req.body ?? {});
    res.json(await svc.join(userId(req), uuidParam(req), body.quantity));
  });

  r.delete('/:id/join', async (req, res) => {
    res.json(await svc.leave(userId(req), uuidParam(req)));
  });

  return r;
}
