import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ItemUnitStatus } from '../../../generated/prisma/client';
import { IItemUnitRepository } from '../../../domain/interfaces/repositories/item-unit.repository.interface';
import { PrismaService } from '../../../infrastructure/persistence/prisma/prisma.service';
import { DetachUnitUseCase } from './detach-unit.use-case';

const installedUnit = {
  id: 10,
  itemId: 2,
  serialNumber: 'PIS-1',
  status: ItemUnitStatus.INSTALLED,
  parentUnitId: 20,
  soldTransactionItemId: null,
  remarks: null,
  createdAt: new Date(),
  updatedAt: new Date(),
} as any;

describe('DetachUnitUseCase', () => {
  let itemUnitRepository: {
    findById: ReturnType<typeof vi.fn>;
    transitionStatus: ReturnType<typeof vi.fn>;
  };
  let tx: {
    stock: {
      findFirst: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };
  };
  let prisma: { $transaction: ReturnType<typeof vi.fn> };
  let useCase: DetachUnitUseCase;

  beforeEach(() => {
    itemUnitRepository = {
      findById: vi
        .fn()
        .mockResolvedValueOnce(installedUnit)
        .mockResolvedValueOnce({
          ...installedUnit,
          status: ItemUnitStatus.IN_STOCK,
          parentUnitId: null,
        }),
      transitionStatus: vi.fn().mockResolvedValue(true),
    };
    tx = {
      stock: {
        findFirst: vi.fn().mockResolvedValue({ id: 5, itemId: 2, quantity: 2 }),
        update: vi.fn().mockResolvedValue({ id: 5 }),
        create: vi.fn().mockResolvedValue({ id: 6 }),
      },
    };
    prisma = {
      $transaction: vi.fn(
        async (callback: (client: any) => Promise<unknown>) => callback(tx),
      ),
    };

    useCase = new DetachUnitUseCase(
      itemUnitRepository as unknown as IItemUnitRepository,
      prisma as unknown as PrismaService,
    );
  });

  it('returns the unit to stock and restocks the component item', async () => {
    const result = await useCase.execute(10);

    expect(itemUnitRepository.transitionStatus).toHaveBeenCalledWith(
      10,
      [ItemUnitStatus.INSTALLED],
      { status: ItemUnitStatus.IN_STOCK, parentUnitId: null },
    );
    expect(tx.stock.update).toHaveBeenCalledWith({
      where: { id: 5 },
      data: { quantity: { increment: 1 }, lastRefilled: expect.any(Date) },
    });
    expect(result.status).toBe(ItemUnitStatus.IN_STOCK);
  });
});
