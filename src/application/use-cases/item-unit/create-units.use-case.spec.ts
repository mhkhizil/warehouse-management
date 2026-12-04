import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ItemTrackingMode,
  ItemUnitStatus,
} from '../../../generated/prisma/client';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import { IItemUnitRepository } from '../../../domain/interfaces/repositories/item-unit.repository.interface';
import { PrismaService } from '../../../infrastructure/persistence/prisma/prisma.service';
import { CreateItemUnitsUseCase } from './create-units.use-case';

const buildItem = (overrides: Record<string, unknown> = {}) =>
  ({
    id: 1,
    name: 'Engine',
    brand: null,
    type: null,
    price: 100,
    isSellable: true,
    remarks: null,
    parentItemId: null,
    trackingMode: ItemTrackingMode.SERIAL,
    isDeleted: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  }) as any;

const buildUnit = (id: number, serialNumber: string) =>
  ({
    id,
    itemId: 1,
    serialNumber,
    status: ItemUnitStatus.IN_STOCK,
    parentUnitId: null,
    soldTransactionItemId: null,
    remarks: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }) as any;

describe('CreateItemUnitsUseCase', () => {
  let itemRepository: { findById: ReturnType<typeof vi.fn> };
  let itemUnitRepository: {
    findBySerials: ReturnType<typeof vi.fn>;
    createMany: ReturnType<typeof vi.fn>;
  };
  let tx: {
    stock: {
      findFirst: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };
  };
  let prisma: { $transaction: ReturnType<typeof vi.fn> };
  let useCase: CreateItemUnitsUseCase;

  beforeEach(() => {
    itemRepository = { findById: vi.fn().mockResolvedValue(buildItem()) };
    itemUnitRepository = {
      findBySerials: vi.fn().mockResolvedValue([]),
      createMany: vi.fn().mockResolvedValue([buildUnit(1, 'ENG-1')]),
    };
    tx = {
      stock: {
        findFirst: vi.fn().mockResolvedValue({ id: 5, itemId: 1, quantity: 2 }),
        update: vi.fn().mockResolvedValue({ id: 5 }),
        create: vi.fn().mockResolvedValue({ id: 6 }),
      },
    };
    prisma = {
      $transaction: vi.fn(
        async (callback: (client: any) => Promise<unknown>) => callback(tx),
      ),
    };

    useCase = new CreateItemUnitsUseCase(
      itemRepository as unknown as IItemRepository,
      itemUnitRepository as unknown as IItemUnitRepository,
      prisma as unknown as PrismaService,
    );
  });

  it('rejects an item that is not SERIAL tracked', async () => {
    itemRepository.findById.mockResolvedValue(
      buildItem({ trackingMode: ItemTrackingMode.QUANTITY }),
    );

    await expect(
      useCase.execute(1, { serials: ['ENG-1'] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      useCase.execute(1, { serials: ['ENG-1'] }),
    ).rejects.toThrow('enable SERIAL tracking first');

    expect(itemUnitRepository.createMany).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects serial numbers that already exist for the item', async () => {
    itemUnitRepository.findBySerials.mockResolvedValue([buildUnit(1, 'ENG-1')]);

    await expect(
      useCase.execute(1, { serials: ['ENG-1', 'ENG-2'] }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(itemUnitRepository.findBySerials).toHaveBeenCalledWith(1, [
      'ENG-1',
      'ENG-2',
    ]);
    expect(itemUnitRepository.createMany).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
