import clsx from 'clsx';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';

const STEPS = [
  { label: 'Товары', to: '/basket' },
  { label: 'Сравнение', to: '/compare' },
  { label: 'Лучший план', to: null },
  { label: 'Заказ', to: null },
] as const;

/** Shows where the user is in the purchase path: 1 basket → 2 compare → 3 plan → 4 order. */
export function FlowSteps({ current }: { current: 1 | 2 | 3 | 4 }) {
  return (
    <nav aria-label="Шаги закупки" className="mb-4">
      <ol className="flex items-center gap-1">
        {STEPS.map((s, i) => {
          const n = i + 1;
          const done = n < current;
          const active = n === current;
          const body = (
            <>
              <span
                className={clsx(
                  'flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                  done && 'bg-success text-white',
                  active && 'bg-primary text-white',
                  !done && !active && 'bg-surface-2 text-muted',
                )}
              >
                {done ? <Check className="size-3.5" /> : n}
              </span>
              <span className={clsx('truncate text-xs', active ? 'font-semibold text-ink' : 'text-muted', !active && 'hidden sm:inline')}>
                {s.label}
              </span>
            </>
          );
          return (
            <li key={s.label} className={clsx('flex min-w-0 items-center gap-1', active ? 'flex-auto' : 'sm:flex-auto')} aria-current={active ? 'step' : undefined}>
              {done && s.to ? (
                <Link to={s.to} className="flex min-w-0 items-center gap-1.5 rounded-md">
                  {body}
                </Link>
              ) : (
                <span className="flex min-w-0 items-center gap-1.5">{body}</span>
              )}
              {n < STEPS.length && <span aria-hidden className="mx-1 h-px min-w-3 flex-1 bg-line" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
