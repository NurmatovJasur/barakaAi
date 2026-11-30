import clsx from 'clsx';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

export interface Slide {
  id: string;
  title: string;
  text: string;
  action: ReactNode;
  tone: 'primary' | 'dark' | 'warm';
}

const TONES: Record<Slide['tone'], string> = {
  primary: 'bg-primary text-white',
  dark: 'bg-[#0f172a] text-white',
  warm: 'bg-[#fef3c7] text-[#1f2937]',
};

/** Promo banners. Auto-advances every 7 s unless the user prefers reduced motion; pauses on hover/focus. */
export function HeroCarousel({ slides }: { slides: Slide[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = slides.length;

  useEffect(() => {
    if (paused || n < 2 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 7000);
    return () => clearInterval(t);
  }, [paused, n]);

  const s = slides[i];
  return (
    <section
      aria-roledescription="карусель"
      aria-label="Предложения BarakaAI"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={clsx('relative overflow-hidden rounded-2xl', TONES[s.tone])}
    >
      <div className="flex min-h-[200px] items-center gap-4 p-5 sm:min-h-[240px] sm:p-8">
        <div className="relative z-10 max-w-lg" aria-live="polite">
          <h2 className="text-2xl leading-tight font-bold sm:text-3xl">{s.title}</h2>
          <p className="mt-2 text-sm opacity-85 sm:text-base">{s.text}</p>
          <div className="mt-4">{s.action}</div>
        </div>
        <img
          src="/logo-512.png"
          alt=""
          aria-hidden
          className="pointer-events-none absolute -right-6 -bottom-8 w-40 opacity-95 sm:static sm:ml-auto sm:w-56"
        />
      </div>
      {n > 1 && (
        <>
          <button
            aria-label="Предыдущий баннер"
            onClick={() => setI((x) => (x - 1 + n) % n)}
            className="absolute top-1/2 left-2 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-ink sm:flex"
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            aria-label="Следующий баннер"
            onClick={() => setI((x) => (x + 1) % n)}
            className="absolute top-1/2 right-2 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-ink sm:flex"
          >
            <ChevronRight className="size-5" />
          </button>
          <div className="absolute bottom-3 left-5 flex gap-1.5 sm:left-8">
            {slides.map((sl, k) => (
              <button
                key={sl.id}
                aria-label={`Баннер ${k + 1} из ${n}`}
                aria-current={k === i}
                onClick={() => setI(k)}
                className={clsx('h-1.5 rounded-full transition-all', k === i ? 'w-6 bg-current' : 'w-1.5 bg-current opacity-40')}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
