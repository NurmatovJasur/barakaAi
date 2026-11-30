import { PRODUCT_PHOTOS, productLabel } from '@smp/shared';
import { Card } from '../../components/ui';

/** Attribution for product photos (required by CC BY / CC BY-SA). */
export function CreditsPage() {
  return (
    <div>
      <h1 className="mb-1 text-xl font-semibold">Источники фотографий</h1>
      <p className="mb-3 text-sm text-muted">
        Фото товаров — реальные снимки с Wikimedia Commons под свободными лицензиями. Они иллюстративные и не
        показывают товар конкретного поставщика.
      </p>
      <Card className="divide-y divide-line">
        {Object.entries(PRODUCT_PHOTOS).map(([name, p]) => (
          <div key={name} className="flex items-center gap-3 px-3 py-2.5">
            <img src={p.url} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-10 shrink-0 rounded-lg object-cover" />
            <div className="min-w-0 text-sm">
              <p className="font-medium">{productLabel(name)}</p>
              <p className="truncate text-xs text-muted">
                {p.author} ·{' '}
                <a href={p.source} target="_blank" rel="noreferrer noopener" className="text-primary underline">
                  {p.license}
                </a>
              </p>
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}
