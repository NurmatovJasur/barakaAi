import type { Paginated, ProductSummaryDto, Unit } from '@smp/shared';
import { request } from '../../services/api';

export interface PhotoPriceStatus {
  available: boolean;
  model: string | null;
  note: string;
}

export interface MatchedProduct {
  id: string;
  name: string;
  unit: Unit;
}

export interface RecognitionResult {
  productName: string | null;
  price: number | null;
  currency: string | null;
  unit: Unit | null;
  rawText: string | null;
  confidence: null;
  matchedProduct: MatchedProduct | null;
  notes: string[];
  model: string;
}

export interface PriceObservation {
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
  isDemo?: boolean;
}

export interface ObservationInput {
  productId: string;
  price: number;
  unit: Unit;
  currency: string;
  source: 'photo' | 'manual';
  note?: string;
}

export type ImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export const photoPriceApi = {
  status: () => request<PhotoPriceStatus>('/photo-price/status'),
  recognize: (imageBase64: string, mimeType: ImageMime) =>
    request<RecognitionResult>('/photo-price/recognize', { method: 'POST', json: { imageBase64, mimeType } }),
  observations: () => request<PriceObservation[]>('/photo-price/observations'),
  create: (input: ObservationInput) =>
    request<PriceObservation>('/photo-price/observations', { method: 'POST', json: input }),
  remove: (id: string) => request<void>(`/photo-price/observations/${id}`, { method: 'DELETE' }),
  products: () => request<Paginated<ProductSummaryDto>>('/products?pageSize=50'),
};

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MAX_SIDE = 1600;

const blobToBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(',')[1] ?? '');
    fr.onerror = () => reject(new Error('Не удалось прочитать файл'));
    fr.readAsDataURL(blob);
  });

/** Downscales any image to ≤1600px on the long side and re-encodes as JPEG, in the browser only. */
export async function prepareImage(file: File): Promise<{ base64: string; mimeType: ImageMime; previewUrl: string; bytes: number }> {
  if (!file.type.startsWith('image/')) throw new Error('Выберите файл изображения');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Не удалось открыть изображение (формат не поддерживается)'));
      el.src = url;
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Браузер не поддерживает обработку изображений');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    let blob: Blob | null = null;
    for (const q of [0.85, 0.7, 0.55, 0.4]) {
      blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', q));
      if (blob && blob.size <= MAX_UPLOAD_BYTES) break;
    }
    if (!blob) throw new Error('Не удалось сжать изображение');
    if (blob.size > MAX_UPLOAD_BYTES) throw new Error('Фото слишком большое даже после сжатия (больше 4 МБ)');
    return { base64: await blobToBase64(blob), mimeType: 'image/jpeg', previewUrl: URL.createObjectURL(blob), bytes: blob.size };
  } finally {
    URL.revokeObjectURL(url);
  }
}
