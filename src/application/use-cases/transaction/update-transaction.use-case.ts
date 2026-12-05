import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Transaction } from '../../../generated/prisma/client';
import { TRANSACTION_REPOSITORY } from '../../../domain/constants/repository.tokens';
import { ITransactionRepository } from '../../../domain/interfaces/repositories/transaction.repository.interface';
import { UpdateTransactionDto } from '../../dtos/transaction/update-transaction.dto';

@Injectable()
export class UpdateTransactionUseCase {
  private readonly logger = new Logger(UpdateTransactionUseCase.name);

  constructor(
    @Inject(TRANSACTION_REPOSITORY)
    private readonly transactionRepository: ITransactionRepository,
  ) {}

  async execute(
    id: number,
    updateTransactionDto: UpdateTransactionDto,
  ): Promise<Transaction> {
    this.logger.log(`Updating transaction with ID: ${id}`);

    // Check if transaction exists
    const transaction = await this.transactionRepository.findById(id);
    if (!transaction) {
      this.logger.warn(`Transaction with ID ${id} not found`);
      throw new NotFoundException(`Transaction with ID ${id} not found`);
    }

    // Line items are not reconciled on update (stock still reflects the sale),
    // so accepting them would either be silently dropped or crash Prisma's
    // `transaction.update`. Fail loudly instead of corrupting the totals.
    const items = (updateTransactionDto as { items?: unknown[] }).items;
    if (Array.isArray(items) && items.length > 0) {
      throw new BadRequestException(
        'Transaction line items cannot be changed; delete the transaction and create a new one',
      );
    }

    // Line items are immutable, so the header total must stay in sync with them.
    if (
      updateTransactionDto.totalAmount !== undefined &&
      Math.abs(
        Number(updateTransactionDto.totalAmount) - Number(transaction.totalAmount),
      ) > 0.01
    ) {
      throw new BadRequestException(
        'Transaction total cannot be changed; line items are immutable',
      );
    }

    // Update transaction
    return await this.transactionRepository.update(id, updateTransactionDto);
  }
}
