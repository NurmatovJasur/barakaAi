import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BasketDto, OfferDto } from '@smp/shared';
import { basketWith, page, products, run } from './fixtures';

const apiMock = vi.hoisted(() => ({
  products: { list: vi.fn(), get: vi.fn(), offers: vi.fn(), related: vi.fn() },
  basket: { get: vi.fn(), add: vi.fn(), update: vi.fn(), remove: vi.fn(), clear: vi.fn() },
  optimizer: { calculate: vi.fn(), get: vi.fn(), save: vi.fn() },
  dashboard: { stats: vi.fn(), recentPurchases: vi.fn(), priceChanges: vi.fn() },
  analytics: { overview: vi.fn(), savings: vi.fn(), prices: vi.fn() },
  suppliers: { list: vi.fn(), get: vi.fn(), offers: vi.fn(), reviews: vi.fn() },
  purchases: { list: vi.fn(), get: vi.fn(), setStatus: vi.fn(), repeat: vi.fn() },
  assistant: { chat: vi.fn(), status: vi.fn() },
  alerts: { list: vi.fn() },
  offers: { best: vi.fn() },
  favorites: { ids: vi.fn(), list: vi.fn(), add: vi.fn(), remove: vi.fn() },
  auth: { me: vi.fn(), dev: vi.fn(), telegram: vi.fn(), logout: vi.fn(), updateDistrict: vi.fn() },
}));

vi.mock('../services/api', async (orig) => {
  const actual = await orig<typeof import('../services/api')>();
  return { ...actual, api: apiMock };
});

// recharts needs layout APIs that jsdom lacks
vi.mock('recharts', async (orig) => {
  const actual = await orig<typeof import('recharts')>();
  return { ...actual, ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div> };
});

import { AppRoutes, createQueryClient } from '../app/App';
import { useAuth } from '../stores/auth';
import { useUi } from '../stores/ui';
import { ApiError } from '../services/api';
import { Toaster } from '../components/Toaster';

function renderApp(path: string) {
  const qc = createQueryClient();
  qc.setDefaultOptions({ queries: { retry: false } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <Toaster />
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

let basket: BasketDto;

beforeEach(() => {
  vi.clearAllMocks();
  useUi.setState({ cartOpen: false, assistantOpen: false });
  useAuth.setState({
    token: 't',
    user: { id: 'u', telegramId: '1', firstName: 'Demo', lastName: null, username: null, business: { id: 'b', name: 'Demo Shop', district: 'Chilonzor' } },
  });
  basket = basketWith({});
  apiMock.basket.get.mockImplementation(async () => basket);
  apiMock.basket.add.mockImplementation(async (i: { productId: string; quantity: number }) => {
    basket = basketWith({ ...Object.fromEntries(basket.items.map((x) => [x.productId, Number(x.quantity)])), [i.productId]: i.quantity });
    return basket;
  });
  apiMock.basket.update.mockImplementation(async (id: string, q: number) => {
    const item = basket.items.find((x) => x.id === id)!;
    basket = basketWith({ ...Object.fromEntries(basket.items.map((x) => [x.productId, Number(x.quantity)])), [item.productId]: q });
    return basket;
  });
  apiMock.basket.remove.mockImplementation(async (id: string) => {
    basket = basketWith(Object.fromEntries(basket.items.filter((x) => x.id !== id).map((x) => [x.productId, Number(x.quantity)])));
    return basket;
  });
  apiMock.products.list.mockImplementation(async (q: { search?: string }) =>
    page(products.filter((p) => !q.search || p.name.toLowerCase().includes(q.search.toLowerCase()))),
  );
  apiMock.optimizer.calculate.mockResolvedValue(run);
  apiMock.optimizer.get.mockResolvedValue(run);
  apiMock.suppliers.list.mockResolvedValue({ items: [], page: 1, pageSize: 50, total: 0, totalPages: 1 });
  apiMock.alerts.list.mockResolvedValue({ items: [], periodDays: 7, minPercent: 5, disclaimer: '' });
  apiMock.favorites.ids.mockResolvedValue([]);
  apiMock.assistant.status.mockResolvedValue({ engine: 'rule-based', llmConfigured: false, note: 'Gemini не подключён' });
});

describe('Navigation', () => {
  it('has a bottom bar, a basket button and the assistant everywhere', async () => {
    renderApp('/suppliers');
    const nav = screen.getByRole('navigation', { name: 'Основная навигация' });
    for (const label of ['Главная', 'Каталог', 'Корзина', 'Избранное', 'Профиль']) {
      expect(within(nav).getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByLabelText('AI-помощник')).toBeInTheDocument();
    expect(screen.getAllByRole('combobox', { name: 'Поиск товаров' }).length).toBeGreaterThan(0);
    await userEvent.click(within(nav).getByText('Каталог'));
    expect(await screen.findByRole('heading', { name: 'Каталог' })).toBeInTheDocument();
  });

  it('opens the basket drawer from the bottom bar', async () => {
    basket = basketWith({ [products[0].id]: 100 });
    renderApp('/suppliers');
    await userEvent.click(within(screen.getByRole('navigation', { name: 'Основная навигация' })).getByText('Корзина'));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText('Картофель')).toBeInTheDocument();
    expect(within(drawer).getByRole('button', { name: /Оптимизировать закупку/ })).toBeInTheDocument();
  });
});

describe('Catalog', () => {
  it('header search with Enter shows matching products, price always with unit', async () => {
    renderApp('/catalog');
    expect(await screen.findByText('Картофель')).toBeInTheDocument();
    expect(screen.getAllByText('сум/кг').length).toBeGreaterThan(0);
    const search = screen.getAllByRole('combobox', { name: 'Поиск товаров' })[0];
    await userEvent.type(search, 'лук{enter}');
    await waitFor(() => expect(screen.queryByText('Картофель')).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Поиск: «лук»' })).toBeInTheDocument();
  });

  it('adds a product from its card and shows a named toast', async () => {
    renderApp('/catalog');
    await screen.findByText('Картофель');
    await userEvent.click(screen.getAllByRole('button', { name: /В корзину/ })[0]);
    await waitFor(() => expect(apiMock.basket.add).toHaveBeenCalled());
    expect(apiMock.basket.add.mock.calls[0][0]).toEqual({ productId: products[0].id, quantity: 10, unit: 'KG' });
    expect(await screen.findByText('Картофель добавлен в корзину')).toBeInTheDocument();
    // card switches to an inline − qty + control
    expect(await screen.findByLabelText(/Количество Картофель: 10 кг/)).toBeInTheDocument();
  });

  it('changes quantity inline and rejects an invalid one', async () => {
    basket = basketWith({ [products[1].id]: 10 });
    renderApp('/catalog');
    await userEvent.click(await screen.findByLabelText('Больше Лук'));
    await waitFor(() => expect(apiMock.basket.add.mock.calls[0][0]).toEqual({ productId: products[1].id, quantity: 15, unit: 'KG' }));
    await userEvent.click(await screen.findByLabelText(/Количество Лук:/));
    const dialog = screen.getByRole('dialog');
    const input = within(dialog).getByLabelText('Количество');
    await userEvent.clear(input);
    await userEvent.type(input, '0');
    expect(within(dialog).getByText('Количество должно быть больше нуля')).toBeInTheDocument();
    expect(within(dialog).getByText('В закупку').closest('button')).toBeDisabled();
  });
});

describe('Basket', () => {
  beforeEach(() => {
    basket = basketWith({ [products[0].id]: 100, [products[1].id]: 50 });
  });

  it('updates quantity and removes items', async () => {
    renderApp('/basket');
    const input = await screen.findByLabelText('Количество Картофель');
    await userEvent.clear(input);
    await userEvent.type(input, '120{enter}');
    await waitFor(() => expect(apiMock.basket.update).toHaveBeenCalledWith('item-0', 120));
    await userEvent.click(screen.getByLabelText('Удалить Лук'));
    await waitFor(() => expect(screen.queryByText('Лук')).not.toBeInTheDocument());
  });

  it('runs optimization and shows the result', async () => {
    renderApp('/basket');
    await userEvent.click(await screen.findByRole('button', { name: /Подобрать лучшую цену/ }));
    await waitFor(() => expect(apiMock.optimizer.calculate).toHaveBeenCalled());
    const body = apiMock.optimizer.calculate.mock.calls[0][0];
    expect(body.items).toHaveLength(2);
    expect(await screen.findByText('Лучший план закупки')).toBeInTheDocument();
    expect(screen.getByText('Рекомендуем')).toBeInTheDocument();
    expect(screen.getAllByText('540 000 сум').length).toBeGreaterThan(0);
    expect(screen.getByText('Supplier A')).toBeInTheDocument();
    expect(screen.getByText('Supplier B')).toBeInTheDocument();
    expect(screen.getAllByText('60 000 сум').length).toBeGreaterThan(0);
  });

  it('shows an empty state when the basket is empty', async () => {
    basket = basketWith({});
    renderApp('/basket');
    expect(await screen.findByText('Корзина закупки пуста')).toBeInTheDocument();
  });
});

const offer = (o: Partial<OfferDto> & { id: string; supplierId: string; price: string }): OfferDto => ({
  productId: products[0].id,
  productName: 'Картофель',
  supplierName: o.supplierId === 's-a' ? 'Supplier A' : 'Supplier B',
  supplierVerification: 'UNVERIFIED',
  currency: 'UZS',
  unit: 'KG',
  minOrderQuantity: '5',
  availableQuantity: '500',
  deliveryCost: '25000.00',
  deliveryZones: ['ALL'],
  estimatedDeliveryDays: 1,
  lastUpdated: new Date().toISOString(),
  expiresAt: null,
  availabilityStatus: 'AVAILABLE',
  verificationStatus: 'UNVERIFIED',
  dataQualityStatus: 'VALID',
  dataQualityNotes: [],
  freshness: 'FRESH',
  isDemo: true,
  ...o,
});

describe('Supplier comparison', () => {
  it('marks the cheapest usable offer and explains blocked ones', async () => {
    basket = basketWith({ [products[0].id]: 100 });
    apiMock.products.offers.mockResolvedValue([
      offer({ id: 'o-cheap-stale', supplierId: 's-b', price: '2000.00', freshness: 'STALE' }),
      offer({ id: 'o-ok', supplierId: 's-a', price: '3300.00' }),
    ]);
    renderApp('/compare');
    expect(await screen.findByRole('heading', { name: 'Сравнение предложений' })).toBeInTheDocument();
    // Stale cheaper offer is not "best"; the usable one is
    expect(screen.getAllByText('Цена устарела').length).toBeGreaterThan(0);
    const best = screen.getAllByText('Мин. цена');
    expect(best.length).toBeGreaterThan(0);
    expect(screen.getAllByText(/вся закупка|Вся закупка у одного/).length).toBeGreaterThan(0);
  });
});

describe('Price alerts', () => {
  it('filters to the user products and marks all as read', async () => {
    apiMock.alerts.list.mockResolvedValue({
      periodDays: 7,
      minPercent: 5,
      disclaimer: 'демо',
      items: [
        { id: 'a1', kind: 'PRICE_UP', productId: products[0].id, productName: 'Картофель', supplierId: 's-a', supplierName: 'Supplier A', unit: 'KG', previousPrice: '3000.00', currentPrice: '3300.00', changePercent: 10, at: new Date().toISOString(), relevant: true, isBestPrice: false, message: 'Цена на «Картофель» выросла', isDemo: true },
        { id: 'a2', kind: 'PRICE_DOWN', productId: products[1].id, productName: 'Лук', supplierId: 's-b', supplierName: 'Supplier B', unit: 'KG', previousPrice: '3000.00', currentPrice: '2700.00', changePercent: -10, at: new Date().toISOString(), relevant: false, isBestPrice: true, message: 'Цена на «Лук» снизилась', isDemo: true },
      ],
    });
    renderApp('/alerts');
    expect(await screen.findByText('Цена на «Картофель» выросла')).toBeInTheDocument();
    expect(screen.queryByText('Цена на «Лук» снизилась')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Все' }));
    expect(screen.getByText('Цена на «Лук» снизилась')).toBeInTheDocument();
    expect(screen.getAllByText('Новое')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: /Прочитать все/ }));
    expect(screen.queryByText('Новое')).not.toBeInTheDocument();
  });
});

describe('Error states', () => {
  it('shows a readable error and retry when the backend is unavailable', async () => {
    apiMock.products.list.mockRejectedValue(new TypeError('Failed to fetch'));
    renderApp('/catalog');
    expect(await screen.findByText('Не удалось загрузить данные')).toBeInTheDocument();
    expect(screen.getByText(/Сервер недоступен/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Повторить/ })).toBeInTheDocument();
  });

  it('shows an infeasible optimization result clearly', async () => {
    apiMock.optimizer.get.mockResolvedValue({
      ...run,
      optimizationStatus: 'INFEASIBLE',
      recommended: null,
      warnings: [{ code: 'NO_ELIGIBLE_OFFERS', message: 'Лук: нет допустимых предложений.' }],
    });
    renderApp(`/optimizer/${run.id}`);
    expect(await screen.findByText('Допустимый план не найден')).toBeInTheDocument();
    expect(screen.getByText('Лук: нет допустимых предложений.')).toBeInTheDocument();
  });

  it('shows API error messages from the server', async () => {
    apiMock.optimizer.get.mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'Расчёт не найден'));
    renderApp(`/optimizer/${run.id}`);
    expect(await screen.findByText('Расчёт не найден')).toBeInTheDocument();
  });
});
