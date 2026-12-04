import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UpdateItemUseCase } from './update-item.use-case';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import { IStockRepository } from '../../../domain/interfaces/repositories/stock.repository.interface';
import { IItemUnitRepository } from '../../../domain/interfaces/repositories/item-unit.repository.interface';
import { ItemTrackingMode, ItemUnitStatus } from '../../../generated/prisma/client';

const buildItem = (trackingMode: ItemTrackingMode) =>
  ({
    id: 1,
    name: 'Engine',
    brand: null,
    type: null,
    price: 100,
    isSellable: true,
    remarks: null,
    parentItemId: null,
    trackingMode,
    isDeleted: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  }) as any;

describe('UpdateItemUseCase tracking-mode guards', () => {
  let useCase: UpdateItemUseCase;
  let itemRepository: {
    findById: ReturnType<typeof vi.fn>;
    findByName: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let stockRepository: { findByItemId: ReturnType<typeof vi.fn> };
  let itemUnitRepository: { countByStatus: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    itemRepository = {
      findById: vi.fn(),
      findByName: vi.fn(),
      update: vi.fn().mockResolvedValue(buildItem(ItemTrackingMode.SERIAL)),
    };
    stockRepository = { findByItemId: vi.fn().mockResolvedValue(null) };
    itemUnitRepository = { countByStatus: vi.fn().mockResolvedValue(0) };

    useCase = new UpdateItemUseCase(
      itemRepository as unknown as IItemRepository,
      stockRepository as unknown as IStockRepository,
      itemUnitRepository as unknown as IItemUnitRepository,
    );
  });

  it('blocks QUANTITY -> SERIAL while stock is greater than zero', async () => {
    itemRepository.findById.mockResolvedValue(buildItem(ItemTrackingMode.QUANTITY));
    stockRepository.findByItemId.mockResolvedValue({ id: 7, itemId: 1, quantity: 3 });

    await expect(
      useCase.execute(1, { trackingMode: ItemTrackingMode.SERIAL }),
    ).rejects.toThrow(BadRequestException);

    expect(itemRepository.update).not.toHaveBeenCalled();
  });

  it('allows QUANTITY -> SERIAL when stock is zero', async () => {
    itemRepository.findById.mockResolvedValue(buildItem(ItemTrackingMode.QUANTITY));
    stockRepository.findByItemId.mockResolvedValue({ id: 7, itemId: 1, quantity: 0 });

    await useCase.execute(1, { trackingMode: ItemTrackingMode.SERIAL });

    expect(itemRepository.update).toHaveBeenCalledWith(1, {
      trackingMode: ItemTrackingMode.SERIAL,
    });
  });

  it('blocks SERIAL -> QUANTITY while units are in stock or installed', async () => {
    itemRepository.findById.mockResolvedValue(buildItem(ItemTrackingMode.SERIAL));
    itemUnitRepository.countByStatus.mockImplementation(
      (_itemId: number, status: ItemUnitStatus) =>
        Promise.resolve(status === ItemUnitStatus.INSTALLED ? 2 : 0),
    );

    await expect(
      useCase.execute(1, { trackingMode: ItemTrackingMode.QUANTITY }),
    ).rejects.toThrow(
      'All serialized units must be sold/scrapped before switching to QUANTITY',
    );

    expect(itemRepository.update).not.toHaveBeenCalled();
  });
});
