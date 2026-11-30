import { expect, type Locator, type Page } from '@playwright/test';

export class NavBar {
  readonly root: Locator;
  constructor(readonly page: Page) {
    this.root = page.getByRole('navigation', { name: 'Основная навигация' });
  }
  go(tab: 'Главная' | 'Каталог' | 'Избранное' | 'Профиль') {
    return this.root.getByRole('link', { name: new RegExp(`^${tab}`) }).click();
  }
  basketLink() {
    return this.root.getByRole('button', { name: /Корзина/ });
  }
  /** Basket drawer → full basket page (SPA navigation keeps the Telegram session). */
  async openBasketPage() {
    await this.basketLink().click();
    await this.page.getByRole('dialog').getByRole('link', { name: 'Открыть корзину' }).click();
    await expect(this.page.getByRole('heading', { name: 'Моя закупка' })).toBeVisible();
  }
}

export class CatalogPage {
  readonly search: Locator;
  readonly sort: Locator;
  readonly productLinks: Locator;
  constructor(readonly page: Page) {
    this.search = page.getByRole('combobox', { name: 'Поиск товаров' }).first();
    this.sort = page.getByLabel('Сортировка');
    // one product card per item
    this.productLinks = page.locator('main article');
  }

  card(name: string) {
    return this.page.locator('main article').filter({ has: this.page.getByRole('link', { name, exact: true }) });
  }

  async find(name: string) {
    await this.search.fill(name);
    await this.search.press('Enter');
    await expect(this.card(name)).toBeVisible();
  }

  /** Adds a product from its card, then sets the exact quantity via the quantity dialog. */
  async add(name: string, qty: string) {
    await this.find(name);
    await this.card(name).getByRole('button', { name: /В корзину/ }).click();
    await this.page.getByLabel(new RegExp(`^Количество ${name}:`)).click();
    const dialog = this.page.getByRole('dialog');
    await dialog.getByLabel('Количество').fill(qty);
    await dialog.getByRole('button', { name: 'В закупку' }).click();
    await expect(dialog).toBeHidden();
  }

  category(label: string) {
    return this.page.getByRole('button', { name: label, exact: true });
  }

  /** Visible minimum prices of the cards as numbers. */
  async minPrices() {
    const texts = await this.productLinks.locator('span.text-lg').allTextContents();
    return texts.map((t) => Number(t.split('–')[0].replace(/[^\d]/g, '')));
  }
}

export class BasketPage {
  constructor(readonly page: Page) {}
  quantity(product: string) {
    return this.page.getByLabel(`Количество ${product}`);
  }
  remove(product: string) {
    return this.page.getByLabel(`Удалить ${product}`).click();
  }
  async setQuantity(product: string, qty: string) {
    await this.quantity(product).fill(qty);
    await this.quantity(product).press('Enter');
  }
  async clear() {
    await this.page.getByRole('button', { name: 'Очистить закупку' }).click();
    await this.page.getByRole('dialog').getByRole('button', { name: 'Очистить' }).click();
  }
}

export class OptimizationPage {
  readonly heading: Locator;
  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Лучший план закупки' });
  }
  scenarioTab(label: RegExp) {
    return this.page.getByRole('tab', { name: label });
  }
  supplierGroupHeaders() {
    return this.page.locator('main a[href^="/suppliers/"] span.font-semibold');
  }
  async confirmSave() {
    const dialog = this.page.getByRole('dialog', { name: 'Сохранить план закупки?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Сохранить' }).click();
  }
}
