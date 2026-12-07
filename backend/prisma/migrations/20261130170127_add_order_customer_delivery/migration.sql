-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "customerEmail" VARCHAR(254),
ADD COLUMN     "customerName" VARCHAR(200),
ADD COLUMN     "customerPhone" VARCHAR(32),
ADD COLUMN     "deliveryAddress" VARCHAR(500),
ADD COLUMN     "deliveryCity" VARCHAR(120),
ADD COLUMN     "deliveryType" VARCHAR(16),
ADD COLUMN     "pickupPointId" VARCHAR(200);
