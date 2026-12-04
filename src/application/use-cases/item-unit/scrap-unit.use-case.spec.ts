import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ItemUnitStatus } from '../../../generated/prisma/client';
import { IItemUnitRepository } from '../../../domain/interfaces/repositories/item-unit.repository.interface';
import { PrismaService } from '../../../infrastructure/persistence/prisma/prisma.service';
import { ScrapUnitUseCase } from './scrap-unit.use-case';

const inStockUnit = {
  id: 10,
  itemId: 2,
  serialNumber: 'PIS-1',
  status: ItemUnitStatus.IN_STOCK,
  parentUnitId: null,
  soldTransactionItemId: null,
  remarks: null,
  createdAt: new Date(),
  updatedAt: new Date(),
} as any;

describe('ScrapUnitUseCase', () => {
  let itemUnitRepository: {
    findById: ReturnType<typeof vi.fn>;
    transitionStatus: ReturnType<typeof vi.fn>;
  };
  let tx: {
    stock: {
      findFirst: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
  };
  let prisma: { $transaction: ReturnType<typeof vi.fn> };
  let useCase: ScrapUnitUseCase;

  beforeEach(() => {
    itemUnitRepository = {
      findById: vi
        .fn()
        .mockResolvedValueOnce(inStockUnit)
        .mockResolvedValueOnce({
          ...inStockUnit,
          status: ItemUnitStatus.SCRAPPED,
          remarks: 'Cracked',
        }),
      transitionStatus: vi.fn().mockResolvedValue(true),
    };
    tx = {
      stock: {
        findFirst: vi.fn().mockResolvedValue({ id: 5, itemId: 2, quantity: 4 }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };
    prisma = {
      $transaction: vi.fn(
        async (callback: (client: any) => Promise<unknown>) => callback(tx),
      ),
    };

    useCase = new ScrapUnitUseCase(
      itemUnitRepository as unknown as IItemUnitRepository,
      prisma as unknown as PrismaService,
    );
  });

  it('marks the unit scrapped and decrements the stock by one', async () => {
    const result = await useCase.execute(10, { reason: 'Cracked' });

    expect(itemUnitRepository.transitionStatus).toHaveBeenCalledWith(
      10,
      [ItemUnitStatus.IN_STOCK],
      { status: ItemUnitStatus.SCRAPPED, remarks: 'Cracked' },
    );
    expect(tx.stock.updateMany).toHaveBeenCalledWith({
      where: { id: 5, quantity: { gte: 1 } },
      data: { quantity: { decrement: 1 } },
    });
    expect(result.status).toBe(ItemUnitStatus.SCRAPPED);
  });
});
