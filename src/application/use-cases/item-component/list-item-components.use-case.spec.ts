import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ListItemComponentsUseCase } from './list-item-components.use-case';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import { IStockRepository } from '../../../domain/interfaces/repositories/stock.repository.interface';
import {
  IItemComponentRepository,
  ItemComponentWithItem,
} from '../../../domain/interfaces/repositories/item-component.repository.interface';

const buildItem = (id: number) =>
  ({
    id,
    name: `item-${id}`,
    brand: null,
    type: null,
    price: 10,
    isSellable: true,
    remarks: null,
    parentItemId: null,
    isDeleted: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  }) as any;

const buildLine = (componentItemId: number): ItemComponentWithItem =>
  ({
    id: componentItemId,
    parentItemId: 1,
    componentItemId,
    quantity: 1,
    isOptional: false,
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    componentItem: buildItem(componentItemId),
  }) as ItemComponentWithItem;

describe('ListItemComponentsUseCase', () => {
  let useCase: ListItemComponentsUseCase;
  let itemRepository: { findById: ReturnType<typeof vi.fn> };
  let itemComponentRepository: { findByParent: ReturnType<typeof vi.fn> };
  let stockRepository: { findByItemId: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    itemRepository = { findById: vi.fn() };
    itemComponentRepository = { findByParent: vi.fn() };
    stockRepository = { findByItemId: vi.fn() };

    useCase = new ListItemComponentsUseCase(
      itemRepository as unknown as IItemRepository,
      itemComponentRepository as unknown as IItemComponentRepository,
      stockRepository as unknown as IStockRepository,
    );
  });

  it('throws NotFoundException when the parent item does not exist', async () => {
    itemRepository.findById.mockResolvedValue(null);

    await expect(useCase.execute(1)).rejects.toBeInstanceOf(NotFoundException);
    expect(itemComponentRepository.findByParent).not.toHaveBeenCalled();
  });

  it('enriches every component with its on-hand stock', async () => {
    itemRepository.findById.mockResolvedValue(buildItem(1));
    itemComponentRepository.findByParent.mockResolvedValue([
      buildLine(10),
      buildLine(11),
    ]);
    stockRepository.findByItemId.mockImplementation((itemId: number) =>
      Promise.resolve(
        itemId === 10 ? { id: 1, itemId: 10, quantity: 42 } : null,
      ),
    );

    const result = await useCase.execute(1);

    expect(result).toHaveLength(2);
    expect(result[0].onHand).toBe(42);
    expect(result[1].onHand).toBe(0);
  });
});
