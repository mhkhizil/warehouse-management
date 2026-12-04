import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GetItemAvailabilityUseCase } from './get-item-availability.use-case';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import { IStockRepository } from '../../../domain/interfaces/repositories/stock.repository.interface';
import {
  IItemComponentRepository,
  ItemComponentWithItem,
} from '../../../domain/interfaces/repositories/item-component.repository.interface';

const buildItem = (id: number, parentItemId: number | null = null) =>
  ({
    id,
    name: `item-${id}`,
    brand: null,
    type: null,
    price: 10,
    isSellable: true,
    remarks: null,
    parentItemId,
    isDeleted: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  }) as any;

const buildLine = (
  componentItemId: number,
  quantity: number,
  isOptional = false,
): ItemComponentWithItem =>
  ({
    id: componentItemId,
    parentItemId: 1,
    componentItemId,
    quantity,
    isOptional,
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    componentItem: buildItem(componentItemId),
  }) as ItemComponentWithItem;

describe('GetItemAvailabilityUseCase', () => {
  let useCase: GetItemAvailabilityUseCase;
  let itemRepository: { findById: ReturnType<typeof vi.fn> };
  let itemComponentRepository: { findByParent: ReturnType<typeof vi.fn> };
  let stockRepository: { findByItemId: ReturnType<typeof vi.fn> };

  const mockStock = (stockByItemId: Record<number, number | null>) => {
    stockRepository.findByItemId.mockImplementation((itemId: number) => {
      const quantity = stockByItemId[itemId];
      return Promise.resolve(
        quantity === undefined || quantity === null
          ? null
          : { id: itemId * 100, itemId, quantity },
      );
    });
  };

  beforeEach(() => {
    itemRepository = { findById: vi.fn() };
    itemComponentRepository = { findByParent: vi.fn() };
    stockRepository = { findByItemId: vi.fn() };

    useCase = new GetItemAvailabilityUseCase(
      itemRepository as unknown as IItemRepository,
      itemComponentRepository as unknown as IItemComponentRepository,
      stockRepository as unknown as IStockRepository,
    );
  });

  it('computes buildable units from the required components only', async () => {
    itemRepository.findById.mockResolvedValue(buildItem(1));
    itemComponentRepository.findByParent.mockResolvedValue([
      buildLine(10, 2),
      buildLine(11, 3, true),
    ]);
    mockStock({ 1: 5, 10: 10, 11: 3 });

    const result = await useCase.execute(1);

    expect(result.parentItemId).toBe(1);
    expect(result.onHand).toBe(5);
    expect(result.components).toHaveLength(2);
    expect(result.components[0]).toMatchObject({
      componentItemId: 10,
      requiredPerUnit: 2,
      isOptional: false,
      onHand: 10,
      buildable: 5,
    });
    // Optional line is still reported, marked as optional
    expect(result.components[1]).toMatchObject({
      componentItemId: 11,
      requiredPerUnit: 3,
      isOptional: true,
      onHand: 3,
      buildable: 1,
    });
    expect(result.buildableFromParts).toBe(5);
    expect(result.effectiveAvailable).toBe(10);
  });

  it('takes the minimum buildable count across required components', async () => {
    itemRepository.findById.mockResolvedValue(buildItem(1));
    itemComponentRepository.findByParent.mockResolvedValue([
      buildLine(10, 2),
      buildLine(11, 4),
    ]);
    mockStock({ 1: 1, 10: 10, 11: 8 });

    const result = await useCase.execute(1);

    expect(result.components[0].buildable).toBe(5);
    expect(result.components[1].buildable).toBe(2);
    expect(result.buildableFromParts).toBe(2);
    expect(result.effectiveAvailable).toBe(3);
  });

  it('returns zero buildable units when only optional components exist', async () => {
    itemRepository.findById.mockResolvedValue(buildItem(1));
    itemComponentRepository.findByParent.mockResolvedValue([
      buildLine(10, 2, true),
    ]);
    mockStock({ 1: 4, 10: 10 });

    const result = await useCase.execute(1);

    expect(result.buildableFromParts).toBe(0);
    expect(result.effectiveAvailable).toBe(4);
    expect(result.components).toHaveLength(1);
  });

  it('handles an empty bill of materials', async () => {
    itemRepository.findById.mockResolvedValue(buildItem(1));
    itemComponentRepository.findByParent.mockResolvedValue([]);
    mockStock({ 1: 7 });

    const result = await useCase.execute(1);

    expect(result.onHand).toBe(7);
    expect(result.buildableFromParts).toBe(0);
    expect(result.effectiveAvailable).toBe(7);
    expect(result.components).toEqual([]);
  });

  it('treats missing stock rows as zero on hand', async () => {
    itemRepository.findById.mockResolvedValue(buildItem(1));
    itemComponentRepository.findByParent.mockResolvedValue([buildLine(10, 2)]);
    mockStock({});

    const result = await useCase.execute(1);

    expect(result.onHand).toBe(0);
    expect(result.components[0].onHand).toBe(0);
    expect(result.components[0].buildable).toBe(0);
    expect(result.buildableFromParts).toBe(0);
    expect(result.effectiveAvailable).toBe(0);
  });

  it('throws NotFoundException when the parent item does not exist', async () => {
    itemRepository.findById.mockResolvedValue(null);

    await expect(useCase.execute(99)).rejects.toBeInstanceOf(NotFoundException);
    expect(itemComponentRepository.findByParent).not.toHaveBeenCalled();
  });
});
