import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StockMoveType } from '../../../generated/prisma/client';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import { IItemComponentRepository } from '../../../domain/interfaces/repositories/item-component.repository.interface';
import { PrismaService } from '../../../infrastructure/persistence/prisma/prisma.service';
import { DisassembleStockDto } from '../../dtos/stock-movement/disassemble-stock.dto';
import { DisassembleStockUseCase } from './disassemble-stock.use-case';

const parentItem = {
  id: 1,
  name: 'Engine',
  parentItemId: null,
  isDeleted: false,
} as any;

const piston = { id: 2, name: 'Piston', parentItemId: null, isDeleted: false };

describe('DisassembleStockUseCase', () => {
  let itemRepository: { findById: ReturnType<typeof vi.fn> };
  let itemComponentRepository: { findByParent: ReturnType<typeof vi.fn> };
  let tx: {
    stock: {
      findMany: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };
    stockMovement: { create: ReturnType<typeof vi.fn> };
  };
  let prisma: { $transaction: ReturnType<typeof vi.fn> };
  let useCase: DisassembleStockUseCase;

  const dto: DisassembleStockDto = { parentItemId: 1, quantity: 2 };

  beforeEach(() => {
    itemRepository = {
      findById: vi.fn(async (id: number) => {
        if (id === 1) return parentItem;
        return null;
      }),
    };
    itemComponentRepository = {
      findByParent: vi.fn().mockResolvedValue([
        {
          componentItemId: 2,
          quantity: 2,
          isOptional: false,
          componentItem: piston,
        },
      ]),
    };
    tx = {
      stock: {
        findMany: vi.fn(),
        updateMany: vi.fn(),
        update: vi.fn(),
        create: vi.fn(),
      },
      stockMovement: { create: vi.fn() },
    };
    prisma = {
      $transaction: vi.fn(async (callback: (client: any) => Promise<unknown>) =>
        callback(tx),
      ),
    };

    useCase = new DisassembleStockUseCase(
      itemRepository as unknown as IItemRepository,
      itemComponentRepository as unknown as IItemComponentRepository,
      prisma as unknown as PrismaService,
    );
  });

  it('consumes parent stock and restocks the components', async () => {
    tx.stock.findMany.mockImplementation(async ({ where }: any) => {
      if (where.itemId === 1) {
        return [{ id: 20, itemId: 1, quantity: 10 }];
      }
      return [{ id: 10, itemId: 2, quantity: 1 }];
    });
    tx.stock.updateMany.mockResolvedValue({ count: 1 });
    tx.stock.update.mockResolvedValue({ id: 10, itemId: 2, quantity: 5 });

    const expectedLines = [
      {
        componentItemId: 2,
        quantity: 4,
        stockId: 10,
        quantityBefore: 1,
        quantityAfter: 5,
      },
    ];
    tx.stockMovement.create.mockResolvedValue({
      id: 200,
      type: StockMoveType.DISASSEMBLE,
      parentItemId: 1,
      quantity: 2,
      note: null,
      createdBy: null,
      createdAt: new Date('2024-01-01T00:00:00Z'),
      lines: expectedLines,
      parentItem,
    });

    const movement = await useCase.execute(dto);

    expect(movement.type).toBe(StockMoveType.DISASSEMBLE);
    expect(movement.lines).toEqual(expectedLines);

    expect(tx.stock.updateMany).toHaveBeenCalledWith({
      where: { id: 20, quantity: { gte: 2 } },
      data: { quantity: { decrement: 2 } },
    });

    expect(tx.stock.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: {
        quantity: { increment: 4 },
        lastRefilled: expect.any(Date) as Date,
      },
    });

    expect(tx.stockMovement.create).toHaveBeenCalledWith({
      data: {
        type: StockMoveType.DISASSEMBLE,
        parentItemId: 1,
        quantity: 2,
        note: null,
        createdBy: null,
        lines: { create: expectedLines },
      },
      include: { lines: true, parentItem: true },
    });
  });

  it('throws 400 naming the item when parent stock is insufficient', async () => {
    tx.stock.findMany.mockResolvedValue([{ id: 20, itemId: 1, quantity: 1 }]);

    await expect(useCase.execute(dto)).rejects.toThrow(BadRequestException);
    await expect(useCase.execute(dto)).rejects.toThrow(
      'Insufficient stock for item Engine. Required: 2, Available: 1',
    );

    expect(tx.stock.updateMany).not.toHaveBeenCalled();
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
  });

  it('creates component stock rows when the components have none', async () => {
    tx.stock.findMany.mockImplementation(async ({ where }: any) => {
      if (where.itemId === 1) {
        return [{ id: 20, itemId: 1, quantity: 3 }];
      }
      return [];
    });
    tx.stock.updateMany.mockResolvedValue({ count: 1 });
    tx.stock.create.mockResolvedValue({ id: 11, itemId: 2, quantity: 4 });
    tx.stockMovement.create.mockResolvedValue({ id: 201, lines: [] });

    await useCase.execute(dto);

    expect(tx.stock.create).toHaveBeenCalledWith({
      data: {
        itemId: 2,
        quantity: 4,
        refillAlert: false,
        lastRefilled: expect.any(Date) as Date,
      },
    });
    expect(tx.stock.update).not.toHaveBeenCalled();

    expect(tx.stockMovement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lines: {
            create: [
              {
                componentItemId: 2,
                quantity: 4,
                stockId: 11,
                quantityBefore: 0,
                quantityAfter: 4,
              },
            ],
          },
        }),
      }),
    );
  });
});
