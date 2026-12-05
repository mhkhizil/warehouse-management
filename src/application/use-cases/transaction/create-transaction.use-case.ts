import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Transaction, TransactionType, PaymentMethod, ItemTrackingMode, ItemUnitStatus } from '../../../generated/prisma/client';
import {
  TRANSACTION_REPOSITORY,
  TRANSACTION_ITEM_REPOSITORY,
  ITEM_REPOSITORY,
  STOCK_REPOSITORY,
  CUSTOMER_REPOSITORY,
  DEBT_REPOSITORY,
  SUPPLIER_REPOSITORY,
  SUPPLIER_DEBT_REPOSITORY,
  ITEM_UNIT_REPOSITORY,
} from '../../../domain/constants/repository.tokens';
import { ITransactionRepository } from '../../../domain/interfaces/repositories/transaction.repository.interface';
import { ITransactionItemRepository } from '../../../domain/interfaces/repositories/transaction-item.repository.interface';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import { IStockRepository } from '../../../domain/interfaces/repositories/stock.repository.interface';
import { ICustomerRepository } from '../../../domain/interfaces/repositories/customer.repository.interface';
import { IDebtRepository } from '../../../domain/interfaces/repositories/debt.repository.interface';
import { ISupplierRepository } from '../../../domain/interfaces/repositories/supplier.repository.interface';
import { ISupplierDebtRepository } from '../../../domain/interfaces/repositories/supplier-debt.repository.interface';
import { IItemUnitRepository } from '../../../domain/interfaces/repositories/item-unit.repository.interface';
import { CreateTransactionDto } from '../../dtos/transaction/create-transaction.dto';
import { PrismaService } from '../../../infrastructure/persistence/prisma/prisma.service';

@Injectable()
export class CreateTransactionUseCase {
  private readonly logger = new Logger(CreateTransactionUseCase.name);

  constructor(
    @Inject(TRANSACTION_REPOSITORY)
    private readonly transactionRepository: ITransactionRepository,
    @Inject(TRANSACTION_ITEM_REPOSITORY)
    private readonly transactionItemRepository: ITransactionItemRepository,
    @Inject(ITEM_REPOSITORY)
    private readonly itemRepository: IItemRepository,
    @Inject(STOCK_REPOSITORY)
    private readonly stockRepository: IStockRepository,
    @Inject(CUSTOMER_REPOSITORY)
    private readonly customerRepository: ICustomerRepository,
    @Inject(DEBT_REPOSITORY)
    private readonly debtRepository: IDebtRepository,
    @Inject(SUPPLIER_REPOSITORY)
    private readonly supplierRepository: ISupplierRepository,
    @Inject(SUPPLIER_DEBT_REPOSITORY)
    private readonly supplierDebtRepository: ISupplierDebtRepository,
    private readonly prisma: PrismaService,
    @Inject(ITEM_UNIT_REPOSITORY)
    private readonly itemUnitRepository: IItemUnitRepository,
  ) {}

  async execute(
    createTransactionDto: CreateTransactionDto,
  ): Promise<Transaction> {
    this.logger.log(
      `Creating transaction with type: ${createTransactionDto.type} and ${createTransactionDto.items.length} items`,
    );

    // Use Prisma transaction for atomic operations and better performance
    return await this.prisma.$transaction(async (tx) => {
      // Validate customer or supplier based on transaction type
      let customer = null;
      let supplier = null;

      if (createTransactionDto.type === TransactionType.SELL) {
        if (!createTransactionDto.customerId) {
          throw new BadRequestException(
            'Customer ID is required for SELL transactions',
          );
        }

        customer = await tx.customer.findUnique({
          where: { id: createTransactionDto.customerId },
        });
        if (!customer) {
          throw new NotFoundException(
            `Customer with ID ${createTransactionDto.customerId} not found`,
          );
        }
      } else if (createTransactionDto.type === TransactionType.BUY) {
        if (!createTransactionDto.supplierId) {
          throw new BadRequestException(
            'Supplier ID is required for BUY transactions',
          );
        }

        const supplierId =
          typeof createTransactionDto.supplierId === 'string'
            ? parseInt(createTransactionDto.supplierId, 10)
            : createTransactionDto.supplierId;

        supplier = await tx.supplier.findUnique({
          where: { id: supplierId },
        });
        if (!supplier) {
          throw new NotFoundException(
            `Supplier with ID ${supplierId} not found`,
          );
        }
      }

      // Batch fetch all items and stocks in parallel
      const itemIds = createTransactionDto.items.map((item) => item.itemId);
      const [items, stocks] = await Promise.all([
        tx.item.findMany({
          where: { id: { in: itemIds } },
        }),
        tx.stock.findMany({
          where: { itemId: { in: itemIds } },
        }),
      ]);

      // Create maps for quick lookup
      const itemMap = new Map(items.map((item) => [item.id, item]));
      const stockMap = new Map(stocks.map((stock) => [stock.itemId, stock]));

      // Validate all items and calculate total amount
      let calculatedTotalAmount = 0;
      const validatedItems = [];
      // Relative stock changes per item, applied atomically at the end so that
      // duplicate lines and concurrent transactions cannot oversell.
      const stockDeltas = new Map<number, number>();
      const stocksToCreate = new Map<
        number,
        {
          itemId: number;
          quantity: number;
          refillAlert: boolean;
          lastRefilled: Date | string;
        }
      >();

      for (const itemDto of createTransactionDto.items) {
        // Validate item exists
        const item = itemMap.get(itemDto.itemId);
        if (!item) {
          throw new NotFoundException(
            `Item with ID ${itemDto.itemId} not found`,
          );
        }

        if (createTransactionDto.type === TransactionType.SELL) {
          // Check if item is sellable
          if (!item.isSellable) {
            throw new BadRequestException(
              `Item with ID ${itemDto.itemId} is not sellable`,
            );
          }

          // Check stock availability
          const stock = stockMap.get(itemDto.itemId);
          if (!stock) {
            throw new NotFoundException(
              `No stock found for item with ID ${itemDto.itemId}`,
            );
          }

          if (stock.quantity < itemDto.quantity) {
            throw new BadRequestException(
              `Not enough stock for item ${item.name}. Requested: ${itemDto.quantity}, Available: ${stock.quantity}`,
            );
          }

          // SERIAL-tracked items can only be sold by naming the exact units
          if (item.trackingMode === ItemTrackingMode.SERIAL) {
            await this.validateSerialUnits(item, itemDto);
          }

          const totalAmount =
            itemDto.totalAmount || itemDto.unitPrice * itemDto.quantity;
          validatedItems.push({
            ...itemDto,
            stockId: stock.id,
            totalAmount,
            hasWarranty: itemDto.hasWarranty || false,
            warrantyDurationMonths: itemDto.warrantyDurationMonths,
            warrantyStartDate: itemDto.warrantyStartDate,
            warrantyEndDate: itemDto.warrantyEndDate,
            warrantyDescription: itemDto.warrantyDescription,
          });

          // Aggregate the relative change per item (duplicate lines are summed)
          stockDeltas.set(
            itemDto.itemId,
            (stockDeltas.get(itemDto.itemId) ?? 0) - itemDto.quantity,
          );
        } else if (createTransactionDto.type === TransactionType.BUY) {
          // Find or prepare stock creation for BUY transactions
          const stock = stockMap.get(itemDto.itemId);
          const totalAmount =
            itemDto.totalAmount || itemDto.unitPrice * itemDto.quantity;

          if (!stock) {
            // Prepare stock creation
            const existingDraft = stocksToCreate.get(itemDto.itemId);
            if (existingDraft) {
              existingDraft.quantity += itemDto.quantity;
            } else {
              stocksToCreate.set(itemDto.itemId, {
                itemId: itemDto.itemId,
                quantity: itemDto.quantity,
                refillAlert: false,
                lastRefilled: createTransactionDto.date || new Date(),
              });
            }

            validatedItems.push({
              ...itemDto,
              stockId: null, // Will be set after stock creation
              totalAmount,
              hasWarranty: itemDto.hasWarranty || false,
              warrantyDurationMonths: itemDto.warrantyDurationMonths,
              warrantyStartDate: itemDto.warrantyStartDate,
              warrantyEndDate: itemDto.warrantyEndDate,
              warrantyDescription: itemDto.warrantyDescription,
            });
          } else {
            validatedItems.push({
              ...itemDto,
              stockId: stock.id,
              totalAmount,
              hasWarranty: itemDto.hasWarranty || false,
              warrantyDurationMonths: itemDto.warrantyDurationMonths,
              warrantyStartDate: itemDto.warrantyStartDate,
              warrantyEndDate: itemDto.warrantyEndDate,
              warrantyDescription: itemDto.warrantyDescription,
            });

            // Aggregate the relative change per item
            stockDeltas.set(
              itemDto.itemId,
              (stockDeltas.get(itemDto.itemId) ?? 0) + itemDto.quantity,
            );
          }
        }

        calculatedTotalAmount +=
          validatedItems[validatedItems.length - 1].totalAmount;
      }

      // Use provided total amount or calculated amount
      const totalAmount =
        createTransactionDto.totalAmount || calculatedTotalAmount;

      // Set transaction date if not provided
      const transactionDate = createTransactionDto.date || new Date();

      // Validate payment method and account
      await this.validatePaymentMethod(createTransactionDto, tx);

      // Create the main transaction
      const transactionData = {
        type: createTransactionDto.type,
        customerId: createTransactionDto.customerId,
        supplierId: createTransactionDto.supplierId,
        totalAmount,
        date: transactionDate,
        // Payment method fields
        paymentMethod: createTransactionDto.paymentMethod || 'CASH',
        paymentAccountId: createTransactionDto.paymentAccountId,
        cashAmount: createTransactionDto.cashAmount,
        onlineAmount: createTransactionDto.onlineAmount,
      };

      const transaction = await tx.transaction.create({
        data: transactionData,
      });

      // Create missing stocks first (for BUY transactions)
      const createdStockIdByItem = new Map<number, number>();
      for (const stockData of stocksToCreate.values()) {
        const createdStock = await tx.stock.create({
          data: stockData,
        });
        createdStockIdByItem.set(stockData.itemId, createdStock.id);
      }

      // Update validatedItems with new stock IDs
      for (const line of validatedItems) {
        if (line.stockId === null) {
          line.stockId = createdStockIdByItem.get(line.itemId) ?? null;
        }
      }

      // Batch create transaction items
      const transactionItemsData = validatedItems.map((item) => {
        const baseData = {
          transactionId: transaction.id,
          itemId: item.itemId,
          stockId: item.stockId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalAmount: item.totalAmount,
        };

        // Add warranty fields if provided
        if (item.hasWarranty) {
          const warrantyStartDate = item.warrantyStartDate
            ? new Date(item.warrantyStartDate)
            : transactionDate;

          let warrantyEndDate = null;
          if (item.warrantyEndDate) {
            warrantyEndDate = new Date(item.warrantyEndDate);
          } else if (item.warrantyDurationMonths) {
            warrantyEndDate = new Date(warrantyStartDate);
            warrantyEndDate.setMonth(
              warrantyEndDate.getMonth() + item.warrantyDurationMonths,
            );
          }

          return {
            ...baseData,
            hasWarranty: true,
            warrantyDurationMonths: item.warrantyDurationMonths,
            warrantyStartDate,
            warrantyEndDate,
            warrantyDescription: item.warrantyDescription || null,
          };
        }

        return {
          ...baseData,
          hasWarranty: false,
          warrantyDurationMonths: null,
          warrantyStartDate: null,
          warrantyEndDate: null,
          warrantyDescription: null,
        };
      });

      await tx.transactionItem.createMany({
        data: transactionItemsData,
      });

      // Serial-aware selling: link the sold units to their transaction lines
      const serialLines = validatedItems.filter(
        (item) => Array.isArray(item.unitSerials) && item.unitSerials.length > 0,
      );
      if (serialLines.length > 0) {
        const createdTransactionItems = await tx.transactionItem.findMany({
          where: { transactionId: transaction.id },
        });
        const claimedLineIds = new Set<number>();

        for (const line of serialLines) {
          const transactionItem = createdTransactionItems.find(
            (candidate) =>
              !claimedLineIds.has(candidate.id) &&
              candidate.itemId === line.itemId,
          );

          if (!transactionItem) {
            throw new BadRequestException(
              `Could not resolve the persisted transaction line for item with ID ${line.itemId}`,
            );
          }
          claimedLineIds.add(transactionItem.id);

          const markedCount =
            await this.itemUnitRepository.markSoldBySerials(
              line.itemId,
              line.unitSerials,
              transactionItem.id,
            );

          if (markedCount !== line.quantity) {
            throw new BadRequestException(
              `Expected to mark ${line.quantity} serialized unit(s) of item with ID ${line.itemId} as sold, but marked ${markedCount}. Transaction rolled back.`,
            );
          }
        }
      }

      // Apply aggregated stock changes atomically (guarded decrements)
      await this.applyStockDeltas(tx, stockDeltas);

      // Create debt if needed
      let debt = null;
      if (
        createTransactionDto.type === TransactionType.SELL &&
        createTransactionDto.createDebt &&
        createTransactionDto.debt
      ) {
        // Validate debt amount doesn't exceed total transaction amount
        if (createTransactionDto.debt.amount > totalAmount) {
          throw new BadRequestException(
            `Debt amount (${createTransactionDto.debt.amount}) cannot exceed transaction total amount (${totalAmount})`,
          );
        }

        const debtData = {
          ...createTransactionDto.debt,
          transactionId: transaction.id,
          customerId:
            createTransactionDto.debt.customerId ||
            createTransactionDto.customerId,
        };
        debt = await tx.debt.create({ data: debtData });
      }

      // Create supplier debt if needed
      let supplierDebt = null;
      if (
        createTransactionDto.type === TransactionType.BUY &&
        createTransactionDto.createSupplierDebt &&
        createTransactionDto.supplierDebt
      ) {
        // Validate supplier debt amount doesn't exceed total transaction amount
        if (createTransactionDto.supplierDebt.amount > totalAmount) {
          throw new BadRequestException(
            `Supplier debt amount (${createTransactionDto.supplierDebt.amount}) cannot exceed transaction total amount (${totalAmount})`,
          );
        }

        const supplierDebtData = {
          ...createTransactionDto.supplierDebt,
          transactionId: transaction.id,
          supplierId:
            createTransactionDto.supplierDebt.supplierId ||
            createTransactionDto.supplierId,
          dueDate: new Date(createTransactionDto.supplierDebt.dueDate),
        };
        supplierDebt = await tx.supplierDebt.create({ data: supplierDebtData });
      }

      // Fetch transaction items with relations for the response
      const transactionItems = await tx.transactionItem.findMany({
        where: { transactionId: transaction.id },
        include: {
          item: true,
          stock: true,
        },
      });

      // Build the complete response manually (much faster than findById with all relations)
      return {
        ...transaction,
        customer,
        supplier,
        debt: debt ? [debt] : [],
        supplierDebt: supplierDebt ? [supplierDebt] : [],
        transactionItems,
      } as Transaction;
    });
  }

  /**
   * Ensure a SERIAL-tracked item is sold by naming exactly `quantity`
   * distinct units that currently exist for the item and are IN_STOCK.
   */
  /**
   * Applies aggregated relative stock changes inside the caller's transaction.
   * Decrements are guarded (`quantity >= take`) across stock rows, so two
   * concurrent sales can never lose an update or drive stock negative — the
   * loser gets a clear 400 and the whole transaction rolls back.
   */
  private async applyStockDeltas(
    tx: Prisma.TransactionClient,
    deltas: Map<number, number>,
  ): Promise<void> {
    for (const [itemId, delta] of deltas) {
      if (delta === 0) {
        continue;
      }

      const rows = await tx.stock.findMany({
        where: { itemId },
        orderBy: { id: 'asc' },
      });

      if (rows.length === 0) {
        throw new NotFoundException(
          `No stock found for item with ID ${itemId}`,
        );
      }

      if (delta > 0) {
        await tx.stock.update({
          where: { id: rows[0].id },
          data: { quantity: { increment: delta }, lastRefilled: new Date() },
        });
        continue;
      }

      let remaining = -delta;

      for (const row of rows) {
        if (remaining === 0) {
          break;
        }

        const take = Math.min(row.quantity, remaining);
        if (take <= 0) {
          continue;
        }

        const result = await tx.stock.updateMany({
          where: { id: row.id, quantity: { gte: take } },
          data: { quantity: { decrement: take } },
        });

        if (result.count !== 1) {
          throw new BadRequestException(
            `Stock for item with ID ${itemId} changed while processing the transaction; please retry`,
          );
        }

        remaining -= take;
      }

      if (remaining > 0) {
        throw new BadRequestException(
          `Not enough stock for item with ID ${itemId}: short by ${remaining}`,
        );
      }
    }
  }

  private async validateSerialUnits(
    item: { id: number; name: string },
    itemDto: { itemId: number; quantity: number; unitSerials?: string[] },
  ): Promise<void> {
    const unitSerials = itemDto.unitSerials;

    if (!unitSerials || unitSerials.length !== itemDto.quantity) {
      throw new BadRequestException(
        `Item ${item.name} is serial-tracked: exactly ${itemDto.quantity} unit serial number(s) are required`,
      );
    }

    const duplicates = unitSerials.filter(
      (serial, index) => unitSerials.indexOf(serial) !== index,
    );
    if (duplicates.length > 0) {
      throw new BadRequestException(
        `Duplicate serial number(s) for item ${item.name}: ${[...new Set(duplicates)].join(', ')}`,
      );
    }

    const units = await this.itemUnitRepository.findBySerials(
      itemDto.itemId,
      unitSerials,
    );

    const availableSerials = new Set(
      units
        .filter((unit) => unit.status === ItemUnitStatus.IN_STOCK)
        .map((unit) => unit.serialNumber),
    );

    const offendingSerials = unitSerials.filter(
      (serial) => !availableSerials.has(serial),
    );

    if (offendingSerials.length > 0) {
      throw new BadRequestException(
        `Serial number(s) not available for item ${item.name}: ${offendingSerials.join(', ')}`,
      );
    }
  }

  /**
   * Validate payment method and associated payment account
   */
  private async validatePaymentMethod(
    createTransactionDto: CreateTransactionDto,
    tx: any,
  ): Promise<void> {
    const {
      paymentMethod,
      paymentAccountId,
      cashAmount,
      onlineAmount,
      totalAmount,
    } = createTransactionDto;

    // If no payment method specified, default to CASH (no validation needed)
    if (!paymentMethod || paymentMethod === PaymentMethod.CASH) {
      return;
    }

    // ONLINE Payment Validation
    if (paymentMethod === PaymentMethod.ONLINE) {
      if (!paymentAccountId) {
        throw new BadRequestException(
          'Payment account ID is required for ONLINE payments',
        );
      }

      // Validate payment account exists and is active
      const paymentAccount = await tx.paymentAccount.findUnique({
        where: { id: paymentAccountId },
      });

      if (!paymentAccount) {
        throw new BadRequestException(
          `Payment account with ID ${paymentAccountId} not found`,
        );
      }

      if (!paymentAccount.isActive) {
        throw new BadRequestException(
          `Payment account "${paymentAccount.accountName}" is inactive`,
        );
      }
    }

    // HYBRID Payment Validation
    if (paymentMethod === PaymentMethod.HYBRID) {
      if (!paymentAccountId) {
        throw new BadRequestException(
          'Payment account ID is required for HYBRID payments',
        );
      }

      if (cashAmount === undefined || onlineAmount === undefined) {
        throw new BadRequestException(
          'Both cash amount and online amount are required for HYBRID payments',
        );
      }

      if (cashAmount < 0 || onlineAmount < 0) {
        throw new BadRequestException(
          'Cash amount and online amount must be non-negative for HYBRID payments',
        );
      }

      if (cashAmount === 0 && onlineAmount === 0) {
        throw new BadRequestException(
          'At least one payment amount must be greater than zero for HYBRID payments',
        );
      }

      // Validate that cash + online amounts equal total transaction amount
      const calculatedTotal = Number(cashAmount) + Number(onlineAmount);
      const transactionTotal = Number(totalAmount || 0);

      if (Math.abs(calculatedTotal - transactionTotal) > 0.01) {
        // Allow small floating point differences
        throw new BadRequestException(
          `HYBRID payment amounts (cash: ${cashAmount}, online: ${onlineAmount}) must equal transaction total: ${transactionTotal}`,
        );
      }

      // Validate payment account exists and is active
      const paymentAccount = await tx.paymentAccount.findUnique({
        where: { id: paymentAccountId },
      });

      if (!paymentAccount) {
        throw new BadRequestException(
          `Payment account with ID ${paymentAccountId} not found`,
        );
      }

      if (!paymentAccount.isActive) {
        throw new BadRequestException(
          `Payment account "${paymentAccount.accountName}" is inactive`,
        );
      }
    }
  }
}
