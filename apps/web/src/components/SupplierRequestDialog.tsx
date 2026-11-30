import { useQuery } from '@tanstack/react-query';
import { Copy, Mail, MessageCircle, Phone, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Unit } from '@smp/shared';
import { api } from '../services/api';
import { useAuth } from '../stores/auth';
import { haptic, openExternal } from '../lib/telegram';
import { toast } from '../stores/toast';
import { Button, Skeleton } from './ui';
import { pricePerUnit, quantity } from '../utils/format';

export interface RequestLine {
  productName: string;
  quantity: string;
  unit: Unit;
  unitPrice: string;
}

/** Builds a plain-text order request. Prices are quoted as seen in the app so the supplier can confirm them. */
export function buildRequestText(opts: {
  supplierName: string;
  lines: RequestLine[];
  businessName?: string | null;
  district?: string | null;
}) {
  const body = opts.lines
    .map((l) => `• ${l.productName} — ${quantity(l.quantity, l.unit)} по ${pricePerUnit(l.unitPrice, l.unit)}`)
    .join('\n');
  return (
    `Здравствуйте, ${opts.supplierName}!\n\n` +
    `Хотим заказать:\n${body}\n\n` +
    (opts.district ? `Доставка: ${opts.district}, Ташкент.\n` : '') +
    'Подтвердите, пожалуйста, наличие, цену и дату доставки.\n\n' +
    `— ${opts.businessName ?? 'Магазин'} (через BarakaAI)`
  );
}

export function SupplierRequestDialog({
  supplierId,
  supplierName,
  lines,
  onClose,
}: {
  supplierId: string;
  supplierName: string;
  lines: RequestLine[];
  onClose: () => void;
}) {
  const user = useAuth((s) => s.user);
  const supplier = useQuery({ queryKey: ['supplier', supplierId], queryFn: () => api.suppliers.get(supplierId) });
  const initial = useMemo(
    () => buildRequestText({ supplierName, lines, businessName: user?.business?.name, district: user?.business?.district }),
    [supplierName, lines, user],
  );
  const [text, setText] = useState(initial);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      haptic.success();
      toast.success('Текст запроса скопирован');
    } catch {
      toast.error('Не удалось скопировать — выделите текст вручную');
    }
  };

  const s = supplier.data;
  const subject = encodeURIComponent(`Заказ через BarakaAI — ${supplierName}`);
  const body = encodeURIComponent(text);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Запрос поставщику ${supplierName}`}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-surface p-5 pb-[calc(1.25rem+var(--safe-bottom))] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold">Запрос поставщику</h3>
            <p className="text-sm text-muted">{supplierName}</p>
          </div>
          <button aria-label="Закрыть" onClick={onClose} className="rounded-lg p-1 text-muted">
            <X className="size-5" />
          </button>
        </div>

        <label className="mt-4 block text-xs font-medium text-muted" htmlFor="request-text">
          Текст сообщения — можно отредактировать
        </label>
        <textarea
          id="request-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={Math.min(14, text.split('\n').length + 1)}
          className="mt-1 w-full rounded-xl border border-line bg-surface-2 p-3 text-sm outline-none focus:border-primary"
        />

        <p className="mt-2 text-xs text-muted">
          BarakaAI не отправляет сообщение сам: выберите способ связи ниже.
          {s?.isDemo && ' Контакты демонстрационные и не принадлежат реальной компании.'}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={copy}>
            <Copy className="size-4" /> Скопировать
          </Button>
          {supplier.isPending ? (
            <Skeleton className="h-10" />
          ) : s?.telegramUsername ? (
            <Button onClick={() => openExternal(`https://t.me/${s.telegramUsername}`)}>
              <MessageCircle className="size-4" /> Telegram
            </Button>
          ) : (
            <Button onClick={() => openExternal(`https://t.me/share/url?url=${encodeURIComponent('https://t.me')}&text=${body}`)}>
              <MessageCircle className="size-4" /> Переслать в Telegram
            </Button>
          )}
          {s?.email && (
            <a
              href={`mailto:${s.email}?subject=${subject}&body=${body}`}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-line bg-surface text-sm font-medium"
            >
              <Mail className="size-4" /> Email
            </a>
          )}
          {s?.phone && (
            <a
              href={`tel:${s.phone.replace(/\s/g, '')}`}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-line bg-surface text-sm font-medium"
            >
              <Phone className="size-4" /> Позвонить
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
