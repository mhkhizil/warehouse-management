import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RemoveItemComponentUseCase } from './remove-item-component.use-case';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import { IItemComponentRepository } from '../../../domain/interfaces/repositories/item-component.repository.interface';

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

describe('RemoveItemComponentUseCase', () => {
  let useCase: RemoveItemComponentUseCase;
  let itemRepository: { findById: ReturnType<typeof vi.fn> };
  let itemComponentRepository: { remove: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    itemRepository = { findById: vi.fn() };
    itemComponentRepository = { remove: vi.fn() };

    useCase = new RemoveItemComponentUseCase(
      itemRepository as unknown as IItemRepository,
      itemComponentRepository as unknown as IItemComponentRepository,
    );
  });

  it('throws NotFoundException when the parent item does not exist', async () => {
    itemRepository.findById.mockResolvedValue(null);

    await expect(useCase.execute(1, 2)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(itemComponentRepository.remove).not.toHaveBeenCalled();
  });

  it('throws NotFoundException when the component is not part of the item', async () => {
    itemRepository.findById.mockResolvedValue(buildItem(1));
    itemComponentRepository.remove.mockResolvedValue(false);

    await expect(useCase.execute(1, 2)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(itemComponentRepository.remove).toHaveBeenCalledWith(1, 2);
  });

  it('returns true when the component was removed', async () => {
    itemRepository.findById.mockResolvedValue(buildItem(1));
    itemComponentRepository.remove.mockResolvedValue(true);

    const result = await useCase.execute(1, 2);

    expect(result).toBe(true);
    expect(itemComponentRepository.remove).toHaveBeenCalledWith(1, 2);
  });
});
