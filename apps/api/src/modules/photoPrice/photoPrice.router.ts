import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { UNITS } from '@smp/shared';
import { parse, userId, uuidParam } from '../../utils/http';
import { IMAGE_MIME_TYPES, photoPriceService as svc } from './photoPrice.service';

const recognizeSchema = z.object({
  imageBase64: z
    .string({ required_error: 'Нет изображения' })
    .min(16, 'Пустое изображение')
    .refine((s) => !s.startsWith('data:'), 'Передайте base64 без префикса data:'),
  mimeType: z.enum(IMAGE_MIME_TYPES, { errorMap: () => ({ message: 'Поддерживаются только JPEG, PNG и WebP' }) }),
});

const observationSchema = z.object({
  productId: z.string().uuid('Некорректный товар'),
  price: z.coerce
    .number({ invalid_type_error: 'Цена должна быть числом' })
    .positive('Цена должна быть больше 0')
    .max(1_000_000_000_000, 'Слишком большая цена'),
  unit: z.enum(UNITS, { errorMap: () => ({ message: 'Некорректная единица' }) }),
  currency: z.string().trim().min(1).max(10).default('UZS'),
  source: z.enum(['photo', 'manual']),
  note: z.string().trim().max(500, 'Комментарий не длиннее 500 символов').optional(),
});

/**
 * Photo-to-Price. Mount at /api/photo-price behind requireAuth.
 * POST /recognize needs a JSON body parser with a ~6 MB limit (base64 of a 4 MB image).
 */
export function photoPriceRouter(): Router {
  const r = Router();

  r.get('/status', (_req: Request, res: Response) => {
    res.json(svc.status());
  });

  r.post('/recognize', async (req: Request, res: Response) => {
    userId(req);
    const { imageBase64, mimeType } = parse(recognizeSchema, req.body);
    res.json(await svc.recognize(imageBase64, mimeType));
  });

  r.get('/observations', async (req: Request, res: Response) => {
    res.json(await svc.listObservations(userId(req)));
  });

  r.post('/observations', async (req: Request, res: Response) => {
    const input = parse(observationSchema, req.body);
    res.status(201).json(await svc.createObservation(userId(req), input));
  });

  r.delete('/observations/:id', async (req: Request, res: Response) => {
    await svc.deleteObservation(userId(req), uuidParam(req));
    res.status(204).end();
  });

  return r;
}
