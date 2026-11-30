import { z } from 'zod';
import { PRODUCT_NAMES_RU, UNIT_LABELS, productLabel, type Unit } from '@smp/shared';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import { AppError, badRequest, notFound } from '../../utils/errors';
import { D, money } from '../../utils/decimal';

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const GEMINI_TIMEOUT_MS = 45_000;

export const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type ImageMimeType = (typeof IMAGE_MIME_TYPES)[number];

export interface PhotoPriceStatusDto {
  available: boolean;
  model: string | null;
  note: string;
}

export interface MatchedProductDto {
  id: string;
  name: string;
  unit: Unit;
}

export interface RecognitionResultDto {
  productName: string | null;
  price: number | null;
  currency: string | null;
  unit: Unit | null;
  rawText: string | null;
  /** Gemini does not return a calibrated confidence score, so we never invent one. */
  confidence: null;
  matchedProduct: MatchedProductDto | null;
  notes: string[];
  model: string;
}

export interface PriceObservationDto {
  id: string;
  productId: string;
  productName: string;
  price: string;
  unit: Unit;
  currency: string;
  source: string;
  note: string | null;
  observedAt: string;
  /** DEMO market price tag: shared by all users, read-only. */
  isDemo: boolean;
}

export interface CreateObservationInput {
  productId: string;
  price: number;
  unit: Unit;
  currency: string;
  source: 'photo' | 'manual';
  note?: string;
}

/** Defensive schema for the model's JSON — every field may be missing or malformed. */
const modelOutputSchema = z
  .object({
    productName: z.string().trim().max(200).nullish().catch(null),
    price: z
      .union([z.number(), z.string()])
      .nullish()
      .catch(null)
      .transform((v) => {
        if (v == null) return null;
        const n = typeof v === 'number' ? v : Number(String(v).replace(/\s/g, '').replace(',', '.'));
        return Number.isFinite(n) && n > 0 ? n : null;
      }),
    currency: z.string().trim().max(10).nullish().catch(null),
    unit: z.string().trim().max(20).nullish().catch(null),
    rawText: z.string().max(2000).nullish().catch(null),
  })
  .passthrough();

const UNIT_MAP: Record<string, Unit> = {
  kg: 'KG',
  l: 'L',
  pcs: 'PCS',
  pack: 'PACK',
  dozen: 'DOZEN',
};

const PROMPT =
  'You read a photo of a price tag or price list from a grocery store/wholesale market in Tashkent, Uzbekistan. ' +
  'Return ONLY a JSON object, no markdown, with exactly these keys: ' +
  '{"productName": string|null, "price": number|null, "currency": "UZS"|string|null, ' +
  '"unit": "kg"|"l"|"pcs"|"pack"|"dozen"|"bag"|null, "rawText": string|null}. ' +
  'Rules: productName — product name as written (Russian/Uzbek/English), or null if not readable. ' +
  'price — the price per unit as a plain number without spaces or thousand separators (e.g. 12500), or null if not readable. ' +
  'currency — "UZS" if the price is in sum/сум/so\'m, otherwise the currency code, or null if unknown. ' +
  'unit — the unit the price refers to (кг→kg, литр→l, шт→pcs, упаковка/пачка→pack, десяток/дюжина→dozen, мешок→bag), or null if unknown. ' +
  'rawText — the visible text on the tag. Do NOT guess: use null for anything you cannot read. Do not add any other keys.';

function aiNotConfigured() {
  return new AppError(
    503,
    'AI_NOT_CONFIGURED',
    'Распознавание недоступно: не подключён Gemini (GEMINI_API_KEY). Введите данные вручную.',
  );
}

const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

export class PhotoPriceService {
  status(): PhotoPriceStatusDto {
    const available = Boolean(env.GEMINI_API_KEY);
    return {
      available,
      model: available ? env.GEMINI_MODEL : null,
      note: available
        ? `Фото распознаёт Gemini (${env.GEMINI_MODEL}). Изображение не сохраняется — проверьте результат перед сохранением.`
        : 'Gemini не подключён (GEMINI_API_KEY не задан). Можно ввести данные вручную.',
    };
  }

  async recognize(imageBase64: string, mimeType: ImageMimeType): Promise<RecognitionResultDto> {
    if (!env.GEMINI_API_KEY) throw aiNotConfigured();

    const clean = imageBase64.replace(/\s/g, '');
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) throw badRequest('Изображение должно быть в base64 без префикса data:');
    // Decoded size without allocating: 3 bytes per 4 chars minus padding
    const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
    const bytes = Math.floor((clean.length * 3) / 4) - padding;
    if (bytes <= 0) throw badRequest('Пустое изображение');
    if (bytes > MAX_IMAGE_BYTES) throw new AppError(413, 'IMAGE_TOO_LARGE', 'Изображение больше 4 МБ. Уменьшите фото.');

    const model = env.GEMINI_MODEL;
    let res: Response;
    try {
      // The image is only forwarded in memory to Gemini; it is never written to disk or the database.
      res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ inline_data: { mime_type: mimeType, data: clean } }, { text: PROMPT }] }],
            generationConfig: { temperature: 0, responseMimeType: 'application/json', maxOutputTokens: 1024 },
          }),
          signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
        },
      );
    } catch (e) {
      const name = (e as Error).name;
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new AppError(502, 'AI_TIMEOUT', 'Gemini не ответил за 45 секунд. Попробуйте ещё раз или введите данные вручную.');
      }
      throw new AppError(502, 'AI_UNREACHABLE', 'Не удалось связаться с Gemini. Проверьте сеть сервера или введите данные вручную.');
    }

    if (!res.ok) {
      const map: Record<number, string> = {
        400: 'Gemini отклонил запрос (возможно, неподдерживаемое изображение).',
        401: 'Ключ Gemini недействителен.',
        403: 'Ключ Gemini не имеет доступа к модели.',
        404: `Модель Gemini «${model}» не найдена.`,
        429: 'Превышен лимит запросов к Gemini. Попробуйте позже.',
      };
      const msg = map[res.status] ?? `Gemini вернул ошибку (${res.status}).`;
      console.warn('Gemini photo recognition failed:', res.status);
      throw new AppError(502, 'AI_ERROR', `${msg} Введите данные вручную.`);
    }

    const body = (await res.json().catch(() => null)) as {
      candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
      promptFeedback?: { blockReason?: string };
    } | null;
    if (body?.promptFeedback?.blockReason) {
      throw new AppError(502, 'AI_BLOCKED', 'Gemini отказался обрабатывать изображение. Введите данные вручную.');
    }
    const text = body?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
    if (!text) throw new AppError(502, 'AI_EMPTY', 'Gemini вернул пустой ответ. Введите данные вручную.');

    let json: unknown;
    try {
      json = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
    } catch {
      throw new AppError(502, 'AI_BAD_RESPONSE', 'Не удалось разобрать ответ Gemini. Введите данные вручную.');
    }
    const parsed = modelOutputSchema.safeParse(Array.isArray(json) ? json[0] : json);
    if (!parsed.success) {
      throw new AppError(502, 'AI_BAD_RESPONSE', 'Ответ Gemini в неожиданном формате. Введите данные вручную.');
    }
    const out = parsed.data;

    const notes: string[] = [];
    const rawUnit = out.unit ? out.unit.toLowerCase() : null;
    let unit: Unit | null = null;
    if (rawUnit === 'bag') notes.push('мешок — укажите вес');
    else if (rawUnit) {
      unit = UNIT_MAP[rawUnit] ?? null;
      if (!unit) notes.push(`Единица «${out.unit}» не распознана — выберите вручную`);
    }

    const currency = out.currency ? out.currency.toUpperCase() : null;
    if (currency && currency !== 'UZS') notes.push(`Валюта ${currency}: в Live Price Board принимаются только цены в сумах (UZS)`);

    const productName = out.productName || null;
    const matchedProduct = productName ? await this.matchProduct(productName) : null;
    if (productName && !matchedProduct) notes.push('Товар не найден в каталоге — выберите его вручную');
    if (!productName) notes.push('Название товара не распознано');
    if (out.price == null) notes.push('Цена не распознана');

    return {
      productName,
      price: out.price,
      currency,
      unit,
      rawText: out.rawText ?? null,
      confidence: null,
      matchedProduct,
      notes,
      model,
    };
  }

  /** Case-insensitive substring match against English catalog names and their Russian labels. */
  private async matchProduct(name: string): Promise<MatchedProductDto | null> {
    const q = norm(name);
    if (q.length < 2) return null;
    const products = await prisma.product.findMany({
      where: { isActive: true },
      select: { id: true, name: true, unit: true },
    });
    let best: { p: (typeof products)[number]; score: number } | null = null;
    for (const p of products) {
      const candidates = [norm(p.name), PRODUCT_NAMES_RU[p.name] ? norm(PRODUCT_NAMES_RU[p.name]) : null].filter(
        (c): c is string => Boolean(c),
      );
      for (const c of candidates) {
        let score = 0;
        if (c === q) score = 3;
        else if (q.includes(c)) score = 2 + c.length / 1000; // longer catalog name inside the text wins
        else if (c.includes(q)) score = 1;
        if (score > 0 && (!best || score > best.score)) best = { p, score };
      }
    }
    return best ? { id: best.p.id, name: productLabel(best.p.name), unit: best.p.unit as Unit } : null;
  }

  async createObservation(userId: string, input: CreateObservationInput): Promise<PriceObservationDto> {
    const currency = input.currency.toUpperCase();
    if (currency !== 'UZS') {
      throw badRequest(
        'Live Price Board принимает цены только в сумах (UZS). Переведите цену в сумы или не сохраняйте её.',
      );
    }
    const product = await prisma.product.findUnique({ where: { id: input.productId }, select: { id: true, name: true, unit: true } });
    if (!product) throw notFound('Товар');
    if (product.unit !== input.unit) {
      throw badRequest(`Единица не совпадает с каталогом: цена для «${productLabel(product.name)}» указывается за ${UNIT_LABELS[product.unit as Unit]}.`);
    }
    const created = await prisma.priceObservation.create({
      data: {
        userId,
        productId: product.id,
        price: input.price,
        unit: input.unit,
        currency,
        source: input.source,
        note: input.note?.trim() || null,
      },
    });
    return {
      id: created.id,
      productId: product.id,
      productName: productLabel(product.name),
      price: money(D(created.price)),
      unit: created.unit as Unit,
      currency: created.currency,
      source: created.source,
      note: created.note,
      observedAt: created.observedAt.toISOString(),
      isDemo: false,
    };
  }

  async listObservations(userId: string): Promise<PriceObservationDto[]> {
    const rows = await prisma.priceObservation.findMany({
      // the user's own prices plus the shared DEMO market price tags
      where: { OR: [{ userId }, { isDemo: true, userId: null }] },
      orderBy: { observedAt: 'desc' },
      take: 80,
      include: { product: { select: { name: true } } },
    });
    return rows.map((o) => ({
      id: o.id,
      productId: o.productId,
      productName: productLabel(o.product.name),
      price: money(D(o.price)),
      unit: o.unit as Unit,
      currency: o.currency,
      source: o.source,
      note: o.note,
      observedAt: o.observedAt.toISOString(),
      isDemo: o.isDemo,
    }));
  }

  async deleteObservation(userId: string, id: string): Promise<void> {
    const r = await prisma.priceObservation.deleteMany({ where: { id, userId } });
    if (r.count === 0) throw notFound('Запись');
  }
}

export const photoPriceService = new PhotoPriceService();
