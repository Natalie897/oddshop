-- CreateEnum
CREATE TYPE "OrderRequestStatus" AS ENUM ('NEW', 'CONTACTED', 'CONFIRMED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "OrderRequestNotificationStatus" AS ENUM ('PENDING', 'PROCESSING', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "OrderRequest" (
    "id" TEXT NOT NULL,
    "requestNumber" SERIAL NOT NULL,
    "idempotencyKey" VARCHAR(128) NOT NULL,
    "requestHash" VARCHAR(64) NOT NULL,
    "status" "OrderRequestStatus" NOT NULL DEFAULT 'NEW',
    "customerName" VARCHAR(200),
    "customerPhone" VARCHAR(32),
    "customerEmail" VARCHAR(254),
    "deliveryMethod" VARCHAR(50) NOT NULL,
    "deliveryCity" VARCHAR(120),
    "deliveryType" VARCHAR(16),
    "deliveryAddress" VARCHAR(500),
    "pickupPointId" VARCHAR(200),
    "subtotal" INTEGER NOT NULL,
    "discountTotal" INTEGER NOT NULL,
    "deliveryPrice" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "notificationStatus" "OrderRequestNotificationStatus" NOT NULL DEFAULT 'PENDING',
    "notificationAttempts" INTEGER NOT NULL DEFAULT 0,
    "nextNotificationAt" TIMESTAMP(3),
    "notificationSentAt" TIMESTAMP(3),
    "notificationLastError" TEXT,
    "notificationLockedUntil" TIMESTAMP(3),
    "notificationLockToken" VARCHAR(128),
    "orderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "confirmedAt" TIMESTAMP(3),

    CONSTRAINT "OrderRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderRequestItem" (
    "id" TEXT NOT NULL,
    "orderRequestId" TEXT NOT NULL,
    "productId" VARCHAR(80) NOT NULL,
    "variantId" VARCHAR(100) NOT NULL,
    "nameSnapshot" TEXT NOT NULL,
    "sizeSnapshot" TEXT,
    "quantity" INTEGER NOT NULL,
    "unitPriceKop" INTEGER NOT NULL,
    "discountKop" INTEGER NOT NULL,
    "lineTotalKop" INTEGER NOT NULL,

    CONSTRAINT "OrderRequestItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OrderRequest_requestNumber_key" ON "OrderRequest"("requestNumber");

-- CreateIndex
CREATE UNIQUE INDEX "OrderRequest_idempotencyKey_key" ON "OrderRequest"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "OrderRequest_orderId_key" ON "OrderRequest"("orderId");

-- CreateIndex
CREATE INDEX "OrderRequest_notificationStatus_nextNotificationAt_idx" ON "OrderRequest"("notificationStatus", "nextNotificationAt");

-- CreateIndex
CREATE INDEX "OrderRequest_status_createdAt_idx" ON "OrderRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "OrderRequestItem_orderRequestId_idx" ON "OrderRequestItem"("orderRequestId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderRequestItem_orderRequestId_variantId_key" ON "OrderRequestItem"("orderRequestId", "variantId");

-- AddForeignKey
ALTER TABLE "OrderRequest" ADD CONSTRAINT "OrderRequest_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderRequestItem" ADD CONSTRAINT "OrderRequestItem_orderRequestId_fkey" FOREIGN KEY ("orderRequestId") REFERENCES "OrderRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
