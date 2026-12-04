import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ItemTrackingMode,
  ItemUnitStatus,
} from '../../../generated/prisma/client';
import { IItemComponentRepository } from '../../../domain/interfaces/repositories/item-component.repository.interface';
import { IItemUnitRepository } from '../../../domain/interfaces/repositories/item-unit.repository.interface';
import { PrismaService } from '../../../infrastructure/persistence/prisma/prisma.service';
import { InstallUnitUseCase } from './install-unit.use-case';

const buildUnit = (overrides: Record<string, unknown> = {}) =>
  ({
    id: 10,
    itemId: 2,
    serialNumber: 'PIS-1',
    status: ItemUnitStatus.IN_STOCK,
    parentUnitId: null,
    soldTransactionItemId: null,
    remarks: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    item: {
      id: 2,
      name: 'Piston',
      trackingMode: ItemTrackingMode.QUANTITY,
      isDeleted: false,
    },
    ...overrides,
  }) as any;

describe('InstallUnitUseCase', () => {
  let itemUnitRepository: {
    findById: ReturnType<typeof vi.fn>;
    updateUnit: ReturnType<typeof vi.fn>;
  };
  let itemComponentRepository: { findByParent: ReturnType<typeof vi.fn> };
  let tx: {
    stock: {
      findFirst: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
  };
  let prisma: { $transaction: ReturnType<typeof vi.fn> };
  let useCase: InstallUnitUseCase;

  beforeEach(() => {
    const component = buildUnit();
    const parent = buildUnit({
      id: 20,
      itemId: 1,
      serialNumber: 'ENG-1',
      item: {
        id: 1,
        name: 'Engine',
        trackingMode: ItemTrackingMode.SERIAL,
        isDeleted: false,
      },
    });

    itemUnitRepository = {
      findById: vi.fn(async (id: number) =>
        id === 10 ? component : id === 20 ? parent : null,
      ),
      updateUnit: vi.fn(),
    };
    itemComponentRepository = { findByParent: vi.fn().mockResolvedValue([]) };
    tx = {
      stock: {
        findFirst: vi.fn().mockResolvedValue({ id: 5, itemId: 2, quantity: 3 }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };
    prisma = {
      $transaction: vi.fn(
        async (callback: (client: any) => Promise<unknown>) => callback(tx),
      ),
    };

    useCase = new InstallUnitUseCase(
      itemUnitRepository as unknown as IItemUnitRepository,
      itemComponentRepository as unknown as IItemComponentRepository,
      prisma as unknown as PrismaService,
    );
  });

  it('rejects a component that is not part of the parent bill of materials', async () => {
    await expect(useCase.execute(10, { parentUnitId: 20 })).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(itemComponentRepository.findByParent).toHaveBeenCalledWith(1);
    expect(itemUnitRepository.updateUnit).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
