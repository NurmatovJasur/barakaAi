import clsx from 'clsx';
import { Bell, Bot, ChevronLeft, Heart, Home, LayoutGrid, Receipt, ShoppingCart, User, WifiOff } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useBackButton } from '../hooks/useTelegramButtons';
import { useOnline } from '../hooks/useOnline';
import { useBasket } from '../hooks/useBasket';
import { useUnreadAlerts } from '../hooks/useAlerts';
import { useFavoriteIds } from '../hooks/useFavorites';
import { DemoBadge } from '../components/ui';
import { SearchBox } from '../components/SearchBox';
import { RegionSelect } from '../components/RegionSelect';
import { CartDrawer } from '../components/CartDrawer';
import { Drawer } from '../components/Drawer';
import { AssistantChat } from '../components/AssistantChat';
import { useUi } from '../stores/ui';
import { haptic, isTelegram } from '../lib/telegram';
import { uzsShort } from '../utils/format';

const ROOTS = new Set(['/', '/catalog', '/favorites', '/profile']);

/** Secondary sections, shown as a row under the header on desktop and in the profile menu on phones. */
export const SECTIONS = [
  { to: '/catalog', label: 'Каталог' },
  { to: '/prices', label: 'Цены' },
  { to: '/suppliers', label: 'Поставщики' },
  { to: '/basket', label: 'Моя закупка' },
  { to: '/analytics', label: 'Аналитика' },
  { to: '/forecast', label: 'Прогноз спроса' },
  { to: '/group-buying', label: 'Совместные закупки' },
  { to: '/photo-price', label: 'Фото ценника' },
  { to: '/alerts', label: 'Уведомления' },
  { to: '/purchases', label: 'Мои закупки' },
];

function CountBadge({ n, className }: { n: number; className?: string }) {
  if (n <= 0) return null;
  return (
    <span className={clsx('min-w-4 rounded-full bg-danger px-1 text-center text-[10px] leading-4 font-bold text-white', className)}>
      {n > 99 ? '99+' : n}
    </span>
  );
}

function IconLink({ to, label, children, badge }: { to: string; label: string; children: React.ReactNode; badge?: number }) {
  return (
    <NavLink
      to={to}
      aria-label={badge ? `${label}: ${badge}` : label}
      className={({ isActive }) =>
        clsx('relative flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] hover:bg-surface-2', isActive ? 'text-primary' : 'text-muted')
      }
    >
      {children}
      <span className="hidden xl:block">{label}</span>
      <CountBadge n={badge ?? 0} className="absolute -top-0.5 right-0.5" />
    </NavLink>
  );
}

export function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const online = useOnline();
  const basket = useBasket();
  const unread = useUnreadAlerts();
  const favorites = useFavoriteIds();
  const { openCart, openAssistant, assistantOpen, closeAssistant } = useUi();
  const count = basket.data?.items.length ?? 0;
  const isRoot = ROOTS.has(location.pathname);

  useBackButton(!isRoot, () => navigate(-1));

  const cartButton = (
    <button
      onClick={() => {
        haptic.impact('light');
        openCart();
      }}
      aria-label={`Корзина, товаров: ${count}`}
      className="relative flex h-10 items-center gap-2 rounded-xl bg-primary px-3 text-sm font-semibold text-white hover:bg-primary-600"
    >
      <ShoppingCart className="size-5" />
      <span className="hidden sm:inline">Корзина</span>
      {count > 0 && <span className="tabular hidden text-xs font-normal opacity-90 md:inline">≈ {uzsShort(basket.data!.estimatedTotal)}</span>}
      <CountBadge n={count} className="absolute -top-1.5 -right-1.5 ring-2 ring-surface" />
    </button>
  );

  return (
    <div className="flex min-h-[var(--app-height)] flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-surface pt-[calc(var(--safe-top)+var(--content-top))]">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2 lg:gap-4 lg:px-6">
          {!isRoot && !isTelegram() && (
            <button onClick={() => navigate(-1)} className="-ml-2 flex size-8 shrink-0 items-center justify-center rounded-lg text-primary" aria-label="Назад">
              <ChevronLeft className="size-6" />
            </button>
          )}
          <Link to="/" className="flex shrink-0 items-center gap-2" aria-label="BarakaAI — на главную">
            <img src="/logo-192.png" alt="" width={36} height={36} className="size-9" />
            <span className="hidden text-lg font-bold tracking-tight sm:inline">BarakaAI</span>
          </Link>
          <SearchBox className="hidden flex-1 md:block" />
          <div className="ml-auto flex items-center gap-1 md:ml-0">
            <RegionSelect compact />
            <div className="hidden items-center md:flex">
              <IconLink to="/favorites" label="Избранное" badge={favorites.size}>
                <Heart className="size-5" />
              </IconLink>
              <IconLink to="/purchases" label="Заказы">
                <Receipt className="size-5" />
              </IconLink>
            </div>
            <IconLink to="/alerts" label="Уведомления" badge={unread}>
              <Bell className="size-5" />
            </IconLink>
            <div className="hidden md:block">
              <IconLink to="/profile" label="Профиль">
                <User className="size-5" />
              </IconLink>
            </div>
            <div className="hidden md:block">{cartButton}</div>
          </div>
        </div>
        <div className="px-4 pb-2 md:hidden">
          <SearchBox />
        </div>
        <nav aria-label="Разделы" className="scrollbar-none mx-auto hidden max-w-7xl items-center gap-1 overflow-x-auto px-6 pb-2 whitespace-nowrap lg:flex">
          {SECTIONS.map((s) => (
            <NavLink
              key={s.to}
              to={s.to}
              className={({ isActive }) =>
                clsx('rounded-lg px-3 py-1.5 text-sm font-medium', isActive ? 'bg-primary-soft text-primary' : 'text-ink hover:bg-surface-2')
              }
            >
              {s.label}
            </NavLink>
          ))}
          <DemoBadge className="ml-auto" />
        </nav>
        {!online && (
          <div role="status" className="flex items-center justify-center gap-2 bg-warning-soft py-1.5 text-xs font-medium text-warning">
            <WifiOff className="size-3.5" /> Нет подключения к интернету
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-4 pb-[calc(140px+var(--safe-bottom))] lg:px-6 lg:pb-16">
        <Outlet />
      </main>

      {location.pathname !== '/assistant' && (
        <button
          onClick={() => {
            haptic.impact('medium');
            openAssistant();
          }}
          aria-label="AI-помощник"
          className="fixed right-4 bottom-[calc(76px+var(--safe-bottom))] z-30 flex h-12 items-center gap-2 rounded-full bg-ink pr-4 pl-3.5 text-sm font-semibold text-white shadow-lg md:bottom-6"
        >
          <Bot className="size-5" /> Помощник
        </button>
      )}

      <nav
        aria-label="Основная навигация"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[var(--safe-bottom)] md:hidden"
      >
        <div className="grid grid-cols-5">
          {[
            { to: '/', label: 'Главная', icon: Home, end: true },
            { to: '/catalog', label: 'Каталог', icon: LayoutGrid },
          ].map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => haptic.select()}
              className={({ isActive }) =>
                clsx('flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium', isActive ? 'text-primary' : 'text-muted')
              }
            >
              <Icon className="size-5" />
              {label}
            </NavLink>
          ))}
          <button onClick={openCart} className="relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted">
            <ShoppingCart className="size-5" />
            Корзина
            <CountBadge n={count} className="absolute top-2 left-1/2 ml-2" />
          </button>
          {[
            { to: '/favorites', label: 'Избранное', icon: Heart },
            { to: '/profile', label: 'Профиль', icon: User },
          ].map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => haptic.select()}
              className={({ isActive }) =>
                clsx('flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium', isActive ? 'text-primary' : 'text-muted')
              }
            >
              <Icon className="size-5" />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>

      <CartDrawer />
      <Drawer open={assistantOpen} onClose={closeAssistant} title="Помощник по закупкам" wide>
        <AssistantChat onNavigate={closeAssistant} />
      </Drawer>
    </div>
  );
}
