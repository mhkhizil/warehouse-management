import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AddItemComponentUseCase } from './add-item-component.use-case';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import {
  IItemComponentRepository,
  ItemComponentWithItem,
} from '../../../domain/interfaces/repositories/item-component.repository.interface';
import { ItemComponent } from '../../../generated/prisma/client';
import { AddItemComponentDto } from '../../dtos/item/item-component.dto';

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

const buildComponent = (
  parentItemId: number,
  componentItemId: number,
): ItemComponentWithItem =>
  ({
    id: 1,
    parentItemId,
    componentItemId,
    quantity: 1,
    isOptional: false,
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    componentItem: buildItem(componentItemId),
  }) as ItemComponentWithItem;

describe('AddItemComponentUseCase', () => {
  let useCase: AddItemComponentUseCase;
  let itemRepository: {
    findById: ReturnType<typeof vi.fn>;
  };
  let itemComponentRepository: {
    findOne: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    findByParent: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    itemRepository = { findById: vi.fn() };
    itemComponentRepository = {
      findOne: vi.fn(),
      create: vi.fn(),
      findByParent: vi.fn(),
      remove: vi.fn(),
    };

    useCase = new AddItemComponentUseCase(
      itemRepository as unknown as IItemRepository,
      itemComponentRepository as unknown as IItemComponentRepository,
    );
  });

  it('throws NotFoundException when the parent item does not exist', async () => {
    itemRepository.findById.mockResolvedValue(null);
    const dto: AddItemComponentDto = { componentItemId: 2 };

    await expect(useCase.execute(1, dto)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(itemComponentRepository.create).not.toHaveBeenCalled();
  });

  it('throws NotFoundException when the component item does not exist', async () => {
    itemRepository.findById.mockImplementation((id: number) =>
      Promise.resolve(id === 1 ? buildItem(1) : null),
    );
    const dto: AddItemComponentDto = { componentItemId: 2 };

    await expect(useCase.execute(1, dto)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(itemComponentRepository.create).not.toHaveBeenCalled();
  });

  it('rejects an item being a component of itself', async () => {
    itemRepository.findById.mockResolvedValue(buildItem(1));
    const dto: AddItemComponentDto = { componentItemId: 1 };

    await expect(useCase.execute(1, dto)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(itemComponentRepository.create).not.toHaveBeenCalled();
  });

  it('rejects a component that would create a cycle', async () => {
    // item 1 is already a child of item 2, so making item 2 a component of
    // item 1 would create a cycle.
    itemRepository.findById.mockImplementation((id: number) => {
      if (id === 1) return Promise.resolve(buildItem(1, 2));
      if (id === 2) return Promise.resolve(buildItem(2, null));
      return Promise.resolve(null);
    });
    const dto: AddItemComponentDto = { componentItemId: 2 };

    await expect(useCase.execute(1, dto)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(itemComponentRepository.create).not.toHaveBeenCalled();
  });

  it('rejects a component that is already part of the bill of materials', async () => {
    itemRepository.findById.mockImplementation((id: number) =>
      Promise.resolve(buildItem(id)),
    );
    itemComponentRepository.findOne.mockResolvedValue({
      id: 7,
      parentItemId: 1,
      componentItemId: 2,
    } as ItemComponent);
    const dto: AddItemComponentDto = { componentItemId: 2 };

    await expect(useCase.execute(1, dto)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(itemComponentRepository.findOne).toHaveBeenCalledWith(1, 2);
    expect(itemComponentRepository.create).not.toHaveBeenCalled();
  });

  it('creates the bill of materials line on the happy path', async () => {
    itemRepository.findById.mockImplementation((id: number) =>
      Promise.resolve(buildItem(id)),
    );
    itemComponentRepository.findOne.mockResolvedValue(null);
    const created = buildComponent(1, 2);
    itemComponentRepository.create.mockResolvedValue(created);
    const dto: AddItemComponentDto = {
      componentItemId: 2,
      quantity: 3,
      isOptional: true,
      sortOrder: 5,
    };

    const result = await useCase.execute(1, dto);

    expect(itemComponentRepository.create).toHaveBeenCalledWith({
      parentItemId: 1,
      componentItemId: 2,
      quantity: 3,
      isOptional: true,
      sortOrder: 5,
    });
    expect(result).toBe(created);
  });

  it('falls back to the defaults when optional fields are omitted', async () => {
    itemRepository.findById.mockImplementation((id: number) =>
      Promise.resolve(buildItem(id)),
    );
    itemComponentRepository.findOne.mockResolvedValue(null);
    itemComponentRepository.create.mockResolvedValue(buildComponent(1, 2));

    await useCase.execute(1, { componentItemId: 2 } as AddItemComponentDto);

    expect(itemComponentRepository.create).toHaveBeenCalledWith({
      parentItemId: 1,
      componentItemId: 2,
      quantity: 1,
      isOptional: false,
      sortOrder: 0,
    });
  });
});
