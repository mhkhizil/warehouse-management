import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UpdateTransactionUseCase } from './update-transaction.use-case';

describe('UpdateTransactionUseCase', () => {
  let useCase: UpdateTransactionUseCase;
  let transactionRepository: {
    findById: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  const transaction = { id: 10, totalAmount: 250.5 };

  beforeEach(() => {
    transactionRepository = {
      findById: vi.fn().mockResolvedValue(transaction),
      update: vi.fn().mockResolvedValue({ ...transaction, remarks: 'ok' }),
    };
    useCase = new UpdateTransactionUseCase(transactionRepository as any);
  });

  it('rejects a changed totalAmount', async () => {
    await expect(
      useCase.execute(10, { totalAmount: 300 } as any),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(transactionRepository.update).not.toHaveBeenCalled();
  });

  it('accepts an unchanged totalAmount', async () => {
    await useCase.execute(10, { totalAmount: 250.5 } as any);

    expect(transactionRepository.update).toHaveBeenCalledWith(10, {
      totalAmount: 250.5,
    });
  });

  it('still rejects line items in the payload', async () => {
    await expect(
      useCase.execute(10, { items: [{ itemId: 1 }] } as any),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(transactionRepository.update).not.toHaveBeenCalled();
  });

  it('throws 404 when the transaction is missing', async () => {
    transactionRepository.findById.mockResolvedValue(null);

    await expect(
      useCase.execute(99, { totalAmount: 1 } as any),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
