import { prisma } from './config/prisma';
import { OfferRepository } from './repositories/offer.repository';
import { AlertsService } from './services/alerts.service';
import { AuthService } from './services/auth.service';
import { BasketService } from './services/basket.service';
import { DashboardService } from './services/dashboard.service';
import { OptimizerService } from './services/optimizer.service';
import { PriceIntelligenceService } from './services/priceIntelligence.service';
import { ProductService } from './services/product.service';
import { PurchaseService } from './services/purchase.service';
import { SupplierOfferService } from './services/supplierOffer.service';
import { SupplierService } from './services/supplier.service';
import { RuleBasedAssistant } from './services/assistant/ruleBasedAssistant';
import { GeminiAssistant } from './services/assistant/geminiAssistant';
import { FavoritesService } from './services/favorites.service';
import { env } from './config/env';
import type { ProcurementAssistantService } from './services/assistant/assistant.types';

const offerRepo = new OfferRepository(prisma);
const products = new ProductService(prisma);
const prices = new PriceIntelligenceService(prisma);
const optimizer = new OptimizerService(prisma, offerRepo);
const assistant = new GeminiAssistant(
  new RuleBasedAssistant(prisma, optimizer, prices),
  env.GEMINI_API_KEY,
  env.GEMINI_MODEL,
);

export const services = {
  auth: new AuthService(prisma),
  products,
  offers: new SupplierOfferService(prisma, offerRepo),
  suppliers: new SupplierService(prisma),
  basket: new BasketService(prisma, products),
  optimizer,
  purchases: new PurchaseService(prisma),
  prices,
  dashboard: new DashboardService(prisma, prices),
  assistant: assistant as ProcurementAssistantService,
  alerts: new AlertsService(prisma, prices),
  favorites: new FavoritesService(prisma, products),
  assistantStatus: () => assistant.status(),
};
