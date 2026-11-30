-- CreateTable
CREATE TABLE "PriceAlertRule" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "supplierId" UUID,
    "targetPrice" DECIMAL(14,2) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastChecked" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PriceAlertRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceAlertTrigger" (
    "id" UUID NOT NULL,
    "ruleId" UUID NOT NULL,
    "offerId" UUID NOT NULL,
    "supplierId" UUID NOT NULL,
    "price" DECIMAL(14,2) NOT NULL,
    "triggeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceAlertTrigger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupBuy" (
    "id" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "supplierId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "unit" "Unit" NOT NULL,
    "targetQuantity" DECIMAL(12,3) NOT NULL,
    "wholesalePrice" DECIMAL(14,2) NOT NULL,
    "regularPrice" DECIMAL(14,2) NOT NULL,
    "minShare" DECIMAL(12,3) NOT NULL,
    "deadline" TIMESTAMP(3) NOT NULL,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GroupBuy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupBuyParticipant" (
    "id" UUID NOT NULL,
    "groupBuyId" UUID NOT NULL,
    "userId" UUID,
    "businessName" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GroupBuyParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceObservation" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "price" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'UZS',
    "unit" "Unit" NOT NULL,
    "source" TEXT NOT NULL,
    "note" TEXT,
    "observedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceObservation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PriceAlertRule_userId_createdAt_idx" ON "PriceAlertRule"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "PriceAlertTrigger_ruleId_triggeredAt_idx" ON "PriceAlertTrigger"("ruleId", "triggeredAt");

-- CreateIndex
CREATE UNIQUE INDEX "PriceAlertTrigger_ruleId_offerId_price_key" ON "PriceAlertTrigger"("ruleId", "offerId", "price");

-- CreateIndex
CREATE INDEX "GroupBuy_deadline_idx" ON "GroupBuy"("deadline");

-- CreateIndex
CREATE INDEX "GroupBuyParticipant_groupBuyId_idx" ON "GroupBuyParticipant"("groupBuyId");

-- CreateIndex
CREATE UNIQUE INDEX "GroupBuyParticipant_groupBuyId_userId_key" ON "GroupBuyParticipant"("groupBuyId", "userId");

-- CreateIndex
CREATE INDEX "PriceObservation_productId_observedAt_idx" ON "PriceObservation"("productId", "observedAt");

-- CreateIndex
CREATE INDEX "PriceObservation_userId_observedAt_idx" ON "PriceObservation"("userId", "observedAt");

-- AddForeignKey
ALTER TABLE "PriceAlertRule" ADD CONSTRAINT "PriceAlertRule_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceAlertRule" ADD CONSTRAINT "PriceAlertRule_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceAlertRule" ADD CONSTRAINT "PriceAlertRule_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceAlertTrigger" ADD CONSTRAINT "PriceAlertTrigger_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "PriceAlertRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupBuy" ADD CONSTRAINT "GroupBuy_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupBuy" ADD CONSTRAINT "GroupBuy_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupBuyParticipant" ADD CONSTRAINT "GroupBuyParticipant_groupBuyId_fkey" FOREIGN KEY ("groupBuyId") REFERENCES "GroupBuy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupBuyParticipant" ADD CONSTRAINT "GroupBuyParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceObservation" ADD CONSTRAINT "PriceObservation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceObservation" ADD CONSTRAINT "PriceObservation_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
