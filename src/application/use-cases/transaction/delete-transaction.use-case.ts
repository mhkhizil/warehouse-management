import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { TRANSACTION_REPOSITORY } from '../../../domain/constants/repository.tokens';
import { ITransactionRepository } from '../../../domain/interfaces/repositories/transaction.repository.interface';
import { PrismaService } from '../../../infrastructure/persistence/prisma/prisma.service';

@Injectable()
export class DeleteTransactionUseCase {
  private readonly logger = new Logger(DeleteTransactionUseCase.name);

  constructor(
    @Inject(TRANSACTION_REPOSITORY)
    private readonly transactionRepository: ITransactionRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(id: number): Promise<boolean> {
    this.logger.log(`Deleting transaction with ID: ${id}`);

    // Check if transaction exists
    const transaction = await this.transactionRepository.findById(id);
    if (!transaction) {
      this.logger.warn(`Transaction with ID ${id} not found`);
      throw new NotFoundException(`Transaction with ID ${id} not found`);
    }

    // Refunds and debts reference the transaction with a RESTRICT foreign key,
    // so deleting it would surface as an opaque 500. Fail with a clear 400.
    const [refunds, refundTransactions, debts, supplierDebts] =
      await Promise.all([
        this.prisma.refund.count({ where: { originalTransactionId: id } }),
        this.prisma.refund.count({ where: { refundTransactionId: id } }),
        this.prisma.debt.count({ where: { transactionId: id } }),
        this.prisma.supplierDebt.count({ where: { transactionId: id } }),
      ]);

    if (refunds + refundTransactions + debts + supplierDebts > 0) {
      this.logger.warn(
        `Transaction ${id} is referenced by refunds/debts and cannot be deleted`,
      );
      throw new BadRequestException(
        `Transaction ${id} cannot be deleted: ${refunds + refundTransactions} refund(s), ${debts} customer debt(s) and ${supplierDebts} supplier debt(s) reference it. Delete those first.`,
      );
    }

    // Delete transaction
    return await this.transactionRepository.delete(id);
  }
}
