-- Persisted debt-alert feed (list/counters/read state) for the FE alert panel

-- CreateEnum
CREATE TYPE "DebtAlertEntityType" AS ENUM ('CUSTOMER', 'SUPPLIER');

-- CreateEnum
CREATE TYPE "DebtAlertSeverity" AS ENUM ('APPROACHING', 'DUE', 'OVERDUE');

-- CreateTable
CREATE TABLE "DebtAlert" (
    "id" SERIAL NOT NULL,
    "entityType" "DebtAlertEntityType" NOT NULL,
    "entityId" INTEGER NOT NULL,
    "debtId" INTEGER NOT NULL,
    "alertType" "DebtAlertSeverity" NOT NULL,
    "entityName" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DebtAlert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DebtAlert_isRead_createdAt_idx" ON "DebtAlert"("isRead", "createdAt");

-- CreateIndex
CREATE INDEX "DebtAlert_entityType_alertType_idx" ON "DebtAlert"("entityType", "alertType");

-- CreateIndex
CREATE UNIQUE INDEX "DebtAlert_entityType_debtId_alertType_key" ON "DebtAlert"("entityType", "debtId", "alertType");
