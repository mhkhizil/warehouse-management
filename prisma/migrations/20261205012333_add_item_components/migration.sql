-- Phase 1: bill of materials (parent item <-> component items)

-- CreateTable
CREATE TABLE "ItemComponent" (
    "id" SERIAL NOT NULL,
    "parentItemId" INTEGER NOT NULL,
    "componentItemId" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "isOptional" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ItemComponent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ItemComponent_componentItemId_idx" ON "ItemComponent"("componentItemId");

-- CreateIndex
CREATE UNIQUE INDEX "ItemComponent_parentItemId_componentItemId_key" ON "ItemComponent"("parentItemId", "componentItemId");

-- AddForeignKey
ALTER TABLE "ItemComponent" ADD CONSTRAINT "ItemComponent_parentItemId_fkey" FOREIGN KEY ("parentItemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemComponent" ADD CONSTRAINT "ItemComponent_componentItemId_fkey" FOREIGN KEY ("componentItemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
