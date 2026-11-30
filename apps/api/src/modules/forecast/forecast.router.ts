import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { parse, userId } from '../../utils/http';
import { ForecastService } from './forecast.service';

const paramsSchema = z.object({ productId: z.string().uuid('Некорректный productId') });

/** Demand forecast endpoints. Mounted at /api/forecast behind requireAuth. */
export function forecastRouter(service = new ForecastService()): Router {
  const r = Router();
  r.get('/', async (req: Request, res: Response) => {
    res.json(await service.list(userId(req)));
  });
  r.get('/:productId', async (req: Request, res: Response) => {
    const { productId } = parse(paramsSchema, req.params);
    res.json(await service.detail(userId(req), productId));
  });
  return r;
}
