import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StockMoveType } from '../../../generated/prisma/client';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import { IItemComponentRepository } from '../../../domain/interfaces/repositories/item-component.repository.interface';
import { PrismaService } from '../../../infrastructure/persistence/prisma/prisma.service';
import { AssembleStockDto } from '../../dtos/stock-movement/assemble-stock.dto';
import { AssembleStockUseCase } from './assemble-stock.use-case';

const parentItem = {
  id: 1,
  name: 'Engine',
  parentItemId: null,
  isDeleted: false,
} as any;

const piston = {
  id: 2,
  name: 'Piston',
  parentItemId: null,
  isDeleted: false,
} as any;

const createTxMock = () => ({
  stock: {
    findMany: vi.fn(),
    updateMany: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
  },
  stockMovement: {
    create: vi.fn(),
  },
});

describe('AssembleStockUseCase', () => {
  let itemRepository: { findById: ReturnType<typeof vi.fn> };
  let itemComponentRepository: { findByParent: ReturnType<typeof vi.fn> };
  let tx: ReturnType<typeof createTxMock>;
  let prisma: { $transaction: ReturnType<typeof vi.fn> };
  let useCase: AssembleStockUseCase;

  const dto: AssembleStockDto = { parentItemId: 1, quantity: 2 };

  beforeEach(() => {
    itemRepository = {
      findById: vi.fn(async (id: number) => {
        if (id === 1) return parentItem;
        if (id === 2) return piston;
        return null;
      }),
    };
    itemComponentRepository = { findByParent: vi.fn() };
    tx = createTxMock();
    prisma = {
      $transaction: vi.fn(async (callback: (client: any) => Promise<unknown>) =>
        callback(tx),
      ),
    };

    useCase = new AssembleStockUseCase(
      itemRepository as unknown as IItemRepository,
      itemComponentRepository as unknown as IItemComponentRepository,
      prisma as unknown as PrismaService,
    );
  });

  it('throws 404 when the parent item does not exist', async () => {
    await expect(
      useCase.execute({ parentItemId: 999, quantity: 1 }),
    ).rejects.toThrow(NotFoundException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('throws 400 when the item has no bill of materials', async () => {
    itemComponentRepository.findByParent.mockResolvedValue([]);

    await expect(useCase.execute(dto)).rejects.toThrow(BadRequestException);
    await expect(useCase.execute(dto)).rejects.toThrow(
      'Item has no bill of materials; add components first',
    );

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('throws 400 naming the item when component stock is insufficient', async () => {
    itemComponentRepository.findByParent.mockResolvedValue([
      {
        componentItemId: 2,
        quantity: 2,
        isOptional: false,
        componentItem: piston,
      },
    ]);
    tx.stock.findMany.mockResolvedValue([{ id: 10, itemId: 2, quantity: 3 }]);

    await expect(useCase.execute(dto)).rejects.toThrow(BadRequestException);
    await expect(useCase.execute(dto)).rejects.toThrow(
      'Insufficient stock for item Piston. Required: 4, Available: 3',
    );

    expect(tx.stock.updateMany).not.toHaveBeenCalled();
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
  });

  it('consumes stock across rows and records the movement lines', async () => {
    itemComponentRepository.findByParent.mockResolvedValue([
      {
        componentItemId: 2,
        quantity: 2,
        isOptional: false,
        componentItem: piston,
      },
    ]);
    tx.stock.findMany.mockImplementation(async ({ where }: any) => {
      if (where.itemId === 2) {
        return [
          { id: 10, itemId: 2, quantity: 3 },
          { id: 11, itemId: 2, quantity: 5 },
        ];
      }
      return [{ id: 20, itemId: 1, quantity: 0 }];
    });
    tx.stock.updateMany.mockResolvedValue({ count: 1 });
    tx.stock.update.mockResolvedValue({ id: 20, itemId: 1, quantity: 2 });

    const expectedLines = [
      {
        componentItemId: 2,
        quantity: 3,
        stockId: 10,
        quantityBefore: 3,
        quantityAfter: 0,
      },
      {
        componentItemId: 2,
        quantity: 1,
        stockId: 11,
        quantityBefore: 5,
        quantityAfter: 4,
      },
    ];
    tx.stockMovement.create.mockResolvedValue({
      id: 100,
      type: StockMoveType.ASSEMBLE,
      parentItemId: 1,
      quantity: 2,
      note: null,
      createdBy: null,
      createdAt: new Date('2024-01-01T00:00:00Z'),
      lines: expectedLines,
      parentItem,
    });

    const movement = await useCase.execute(dto);

    expect(movement.id).toBe(100);
    expect(movement.type).toBe(StockMoveType.ASSEMBLE);
    expect(movement.lines).toEqual(expectedLines);

    expect(tx.stock.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: 10, quantity: { gte: 3 } },
      data: { quantity: { decrement: 3 } },
    });
    expect(tx.stock.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: 11, quantity: { gte: 1 } },
      data: { quantity: { decrement: 1 } },
    });

    expect(tx.stock.update).toHaveBeenCalledWith({
      where: { id: 20 },
      data: {
        quantity: { increment: 2 },
        lastRefilled: expect.any(Date) as Date,
      },
    });

    expect(tx.stockMovement.create).toHaveBeenCalledWith({
      data: {
        type: StockMoveType.ASSEMBLE,
        parentItemId: 1,
        quantity: 2,
        note: null,
        createdBy: null,
        lines: { create: expectedLines },
      },
      include: { lines: true, parentItem: true },
    });
  });

  it('creates a parent stock row when the item has none', async () => {
    itemComponentRepository.findByParent.mockResolvedValue([
      {
        componentItemId: 2,
        quantity: 2,
        isOptional: false,
        componentItem: piston,
      },
    ]);
    tx.stock.findMany.mockImplementation(async ({ where }: any) => {
      if (where.itemId === 2) {
        return [{ id: 10, itemId: 2, quantity: 4 }];
      }
      return [];
    });
    tx.stock.updateMany.mockResolvedValue({ count: 1 });
    tx.stock.create.mockResolvedValue({ id: 21, itemId: 1, quantity: 2 });
    tx.stockMovement.create.mockResolvedValue({ id: 101, lines: [] });

    await useCase.execute(dto);

    expect(tx.stock.create).toHaveBeenCalledWith({
      data: {
        itemId: 1,
        quantity: 2,
        refillAlert: false,
        lastRefilled: expect.any(Date) as Date,
      },
    });
    expect(tx.stock.update).not.toHaveBeenCalled();
  });

  it('fails the transaction when a guarded stock update does not match a row', async () => {
    itemComponentRepository.findByParent.mockResolvedValue([
      {
        componentItemId: 2,
        quantity: 2,
        isOptional: false,
        componentItem: piston,
      },
    ]);
    tx.stock.findMany.mockResolvedValue([{ id: 10, itemId: 2, quantity: 4 }]);
    tx.stock.updateMany.mockResolvedValue({ count: 0 });

    await expect(useCase.execute(dto)).rejects.toThrow(
      'Stock for item Piston changed while assembling; please retry',
    );
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
  });
});
