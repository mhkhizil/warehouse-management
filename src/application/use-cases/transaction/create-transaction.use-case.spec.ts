import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateTransactionUseCase } from './create-transaction.use-case';
import {
  ItemTrackingMode,
  ItemUnitStatus,
  TransactionType,
} from '../../../generated/prisma/client';

const buildItem = (trackingMode: ItemTrackingMode) => ({
  id: 1,
  name: 'Gearbox',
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
});

const buildUnit = (serial: string, status: ItemUnitStatus) => ({
  id: 1,
  itemId: 1,
  serialNumber: serial,
  status,
  parentUnitId: null,
  soldTransactionItemId: null,
  remarks: null,
});

describe('CreateTransactionUseCase serial-aware selling', () => {
  let useCase: CreateTransactionUseCase;
  let tx: any;
  let itemUnitRepository: {
    findBySerials: ReturnType<typeof vi.fn>;
    markSoldBySerials: ReturnType<typeof vi.fn>;
  };

  const run = (items: any[]) =>
    useCase.execute({
      type: TransactionType.SELL,
      customerId: 1,
      items,
    } as any);

  beforeEach(() => {
    tx = {
      customer: {
        findUnique: vi.fn().mockResolvedValue({ id: 1, name: 'Customer' }),
      },
      item: { findMany: vi.fn().mockResolvedValue([buildItem(ItemTrackingMode.SERIAL)]) },
      stock: {
        findMany: vi
          .fn()
          .mockResolvedValue([{ id: 7, itemId: 1, quantity: 5 }]),
        update: vi.fn().mockResolvedValue({}),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      transaction: {
        create: vi.fn().mockResolvedValue({ id: 100, type: 'SELL' }),
      },
      transactionItem: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
        findMany: vi.fn().mockResolvedValue([{ id: 500, itemId: 1 }]),
      },
    };

    const prisma = {
      $transaction: vi.fn(async (callback: any) => callback(tx)),
    };

    itemUnitRepository = {
      findBySerials: vi
        .fn()
        .mockImplementation((_itemId: number, serials: string[]) =>
          Promise.resolve(
            serials.map((serial, index) => ({
              ...buildUnit(serial, ItemUnitStatus.IN_STOCK),
              id: index + 1,
            })),
          ),
        ),
      markSoldBySerials: vi.fn().mockResolvedValue(2),
    };

    useCase = new CreateTransactionUseCase(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      prisma as any,
      itemUnitRepository as any,
    );
  });

  it('requires unit serials when selling a SERIAL-tracked item', async () => {
    await expect(run([{ itemId: 1, quantity: 2, unitPrice: 100 }])).rejects.toThrow(
      /Gearbox/,
    );

    expect(itemUnitRepository.findBySerials).not.toHaveBeenCalled();
    expect(tx.transaction.create).not.toHaveBeenCalled();
  });

  it('rejects a serial count that does not match the quantity', async () => {
    await expect(
      run([{ itemId: 1, quantity: 2, unitPrice: 100, unitSerials: ['SN-1'] }]),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(itemUnitRepository.findBySerials).not.toHaveBeenCalled();
  });

  it('rejects serials that are not IN_STOCK for the item', async () => {
    itemUnitRepository.findBySerials.mockResolvedValue([
      buildUnit('SN-1', ItemUnitStatus.IN_STOCK),
      buildUnit('SN-2', ItemUnitStatus.SOLD),
    ]);

    await expect(
      run([
        {
          itemId: 1,
          quantity: 2,
          unitPrice: 100,
          unitSerials: ['SN-1', 'SN-2'],
        },
      ]),
    ).rejects.toThrow(/SN-2/);

    expect(itemUnitRepository.markSoldBySerials).not.toHaveBeenCalled();
  });

  it('marks the sold units on the persisted line and keeps the stock decrement', async () => {
    await run([
      { itemId: 1, quantity: 2, unitPrice: 100, unitSerials: ['SN-1', 'SN-2'] },
    ]);

    expect(itemUnitRepository.markSoldBySerials).toHaveBeenCalledWith(
      1,
      ['SN-1', 'SN-2'],
      500,
    );
    expect(tx.stock.updateMany).toHaveBeenCalledWith({
      where: { id: 7, quantity: { gte: 2 } },
      data: { quantity: { decrement: 2 } },
    });
  });

  it('rolls back when the affected unit count does not match the quantity', async () => {
    itemUnitRepository.markSoldBySerials.mockResolvedValue(1);

    await expect(
      run([
        { itemId: 1, quantity: 2, unitPrice: 100, unitSerials: ['SN-1', 'SN-2'] },
      ]),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
