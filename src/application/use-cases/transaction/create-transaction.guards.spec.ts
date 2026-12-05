import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateTransactionUseCase } from './create-transaction.use-case';
import {
  ItemTrackingMode,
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

describe('CreateTransactionUseCase guards', () => {
  let useCase: CreateTransactionUseCase;
  let tx: any;

  const buildUseCase = (item: any, stockRows: any[] = []) => {
    tx = {
      customer: {
        findUnique: vi.fn().mockResolvedValue({ id: 1, name: 'Customer' }),
      },
      supplier: {
        findUnique: vi.fn().mockResolvedValue({ id: 1, name: 'Supplier' }),
      },
      item: { findMany: vi.fn().mockResolvedValue([item]) },
      stock: {
        findMany: vi.fn().mockResolvedValue(stockRows),
        create: vi.fn().mockResolvedValue({ id: 99, itemId: 1 }),
        update: vi.fn().mockResolvedValue({}),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      transaction: {
        create: vi.fn().mockResolvedValue({ id: 100 }),
      },
      transactionItem: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
        findMany: vi.fn().mockResolvedValue([{ id: 500, itemId: 1 }]),
      },
      itemUnit: {
        findMany: vi.fn().mockResolvedValue([]),
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      debt: { create: vi.fn().mockResolvedValue({ id: 1 }) },
      supplierDebt: { create: vi.fn().mockResolvedValue({ id: 1 }) },
    };

    const prisma = { $transaction: vi.fn(async (cb: any) => cb(tx)) };
    const itemUnitRepository = {
      findBySerials: vi.fn().mockResolvedValue([]),
      markSoldBySerials: vi.fn().mockResolvedValue(1),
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
  };

  const buy = (overrides: any = {}) =>
    useCase.execute({
      type: TransactionType.BUY,
      supplierId: 1,
      items: [{ itemId: 1, quantity: 1, unitPrice: 100 }],
      ...overrides,
    } as any);

  const sell = (overrides: any = {}) =>
    useCase.execute({
      type: TransactionType.SELL,
      customerId: 1,
      items: [{ itemId: 1, quantity: 1, unitPrice: 100 }],
      ...overrides,
    } as any);

  beforeEach(() => {
    buildUseCase(buildItem(ItemTrackingMode.QUANTITY), [
      { id: 7, itemId: 1, quantity: 10 },
    ]);
  });

  it('rejects a provided header totalAmount that does not match the line totals', async () => {
    await expect(buy({ totalAmount: 999 })).rejects.toThrow(
      /does not match the sum of line totals/,
    );

    expect(tx.transaction.create).not.toHaveBeenCalled();
  });

  it('rejects a line totalAmount that is not unitPrice * quantity', async () => {
    const error = await buy({
      items: [{ itemId: 1, quantity: 1, unitPrice: 100, totalAmount: 150 }],
    }).catch((caught) => caught);

    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.message).toMatch(/item with ID 1/);
    expect(tx.transaction.create).not.toHaveBeenCalled();
  });

  it('rejects a BUY of a SERIAL item without unit serials', async () => {
    buildUseCase(buildItem(ItemTrackingMode.SERIAL), [
      { id: 7, itemId: 1, quantity: 10 },
    ]);

    await expect(buy()).rejects.toThrow(/serial/i);

    expect(tx.itemUnit.createMany).not.toHaveBeenCalled();
  });

  it('rejects a BUY of a SERIAL item whose serials already exist', async () => {
    buildUseCase(buildItem(ItemTrackingMode.SERIAL), [
      { id: 7, itemId: 1, quantity: 10 },
    ]);
    tx.itemUnit.findMany.mockResolvedValue([{ serialNumber: 'SN-1' }]);

    await expect(
      buy({ items: [{ itemId: 1, quantity: 1, unitPrice: 100, unitSerials: ['SN-1'] }] }),
    ).rejects.toThrow(/already exist/);

    expect(tx.itemUnit.createMany).not.toHaveBeenCalled();
  });

  it('rejects a SELL debt with amount 0', async () => {
    await expect(
      sell({
        createDebt: true,
        debt: { customerId: 1, amount: 0, dueDate: '2030-01-01T00:00:00Z' },
      }),
    ).rejects.toThrow(/must be greater than 0/);

    expect(tx.debt.create).not.toHaveBeenCalled();
  });

  it('rejects a SELL debt whose customerId differs from the transaction customer', async () => {
    await expect(
      sell({
        createDebt: true,
        debt: { customerId: 2, amount: 50, dueDate: '2030-01-01T00:00:00Z' },
      }),
    ).rejects.toThrow(/does not match the transaction customer ID/);

    expect(tx.debt.create).not.toHaveBeenCalled();
  });

  it('rejects createDebt without a debt payload', async () => {
    await expect(sell({ createDebt: true })).rejects.toThrow(
      /Debt payload is required/,
    );

    expect(tx.debt.create).not.toHaveBeenCalled();
  });
});
