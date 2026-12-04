-- Phase 3: serialized unit tracking (opt-in per item)

-- CreateEnum
CREATE TYPE "ItemTrackingMode" AS ENUM ('QUANTITY', 'SERIAL');

-- CreateEnum
CREATE TYPE "ItemUnitStatus" AS ENUM ('IN_STOCK', 'INSTALLED', 'SOLD', 'RETURNED', 'SCRAPPED');

-- AlterTable
ALTER TABLE "Item" ADD COLUMN "trackingMode" "ItemTrackingMode" NOT NULL DEFAULT 'QUANTITY';

-- CreateTable
CREATE TABLE "ItemUnit" (
    "id" SERIAL NOT NULL,
    "itemId" INTEGER NOT NULL,
    "serialNumber" TEXT NOT NULL,
    "status" "ItemUnitStatus" NOT NULL DEFAULT 'IN_STOCK',
    "parentUnitId" INTEGER,
    "soldTransactionItemId" INTEGER,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ItemUnit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ItemUnit_itemId_status_idx" ON "ItemUnit"("itemId", "status");

-- CreateIndex
CREATE INDEX "ItemUnit_parentUnitId_idx" ON "ItemUnit"("parentUnitId");

-- CreateIndex
CREATE UNIQUE INDEX "ItemUnit_itemId_serialNumber_key" ON "ItemUnit"("itemId", "serialNumber");

-- AddForeignKey
ALTER TABLE "ItemUnit" ADD CONSTRAINT "ItemUnit_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemUnit" ADD CONSTRAINT "ItemUnit_parentUnitId_fkey" FOREIGN KEY ("parentUnitId") REFERENCES "ItemUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemUnit" ADD CONSTRAINT "ItemUnit_soldTransactionItemId_fkey" FOREIGN KEY ("soldTransactionItemId") REFERENCES "TransactionItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
