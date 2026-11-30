import { Camera, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';

/** Compact banner linking to /photo-price, for the home page and catalog. */
export function PhotoPriceCta({ className }: { className?: string }) {
  return (
    <Link
      to="/photo-price"
      className={clsx(
        'flex items-center gap-3 rounded-xl border border-line bg-surface p-3 transition hover:border-primary',
        className,
      )}
      aria-label="Фото ценника → цена: распознать цену по фото"
    >
      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
        <Camera className="size-5" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Фото ценника → цена</p>
        <p className="truncate text-xs text-muted">Сфотографируйте ценник — сохраните цену в Live Price Board</p>
      </div>
      <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
    </Link>
  );
}
