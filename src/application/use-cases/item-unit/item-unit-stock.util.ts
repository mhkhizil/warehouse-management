import { BadRequestException } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client';

/**
 * Small helpers that mutate `Stock.quantity` from inside a Prisma
 * transaction. They are intentionally transaction-client based so serialized
 * unit flows can update the aggregate stock row atomically with the unit row.
 */

/** Adds `amount` to the item's stock, creating the stock row when missing. */
export async function incrementStock(
  tx: Prisma.TransactionClient,
  itemId: number,
  amount: number,
): Promise<void> {
  const now = new Date();
  const stock = await tx.stock.findFirst({
    where: { itemId },
    orderBy: { id: 'asc' },
  });

  if (stock) {
    await tx.stock.update({
      where: { id: stock.id },
      data: { quantity: { increment: amount }, lastRefilled: now },
    });
    return;
  }

  await tx.stock.create({
    data: {
      itemId,
      quantity: amount,
      refillAlert: false,
      lastRefilled: now,
    },
  });
}

/**
 * Removes `amount` from the item's stock with a guarded update so a concurrent
 * change can never drive the aggregate row negative.
 */
export async function decrementStockGuarded(
  tx: Prisma.TransactionClient,
  itemId: number,
  amount: number,
  message: string,
): Promise<void> {
  const stock = await tx.stock.findFirst({
    where: { itemId },
    orderBy: { id: 'asc' },
  });

  if (!stock) {
    throw new BadRequestException(message);
  }

  const result = await tx.stock.updateMany({
    where: { id: stock.id, quantity: { gte: amount } },
    data: { quantity: { decrement: amount } },
  });

  if (result.count !== 1) {
    throw new BadRequestException(message);
  }
}
