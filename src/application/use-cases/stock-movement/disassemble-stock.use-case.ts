import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { StockMoveType } from '../../../generated/prisma/client';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import { IItemComponentRepository } from '../../../domain/interfaces/repositories/item-component.repository.interface';
import { StockMovementWithLines } from '../../../domain/interfaces/repositories/stock-movement.repository.interface';
import { PrismaService } from '../../../infrastructure/persistence/prisma/prisma.service';
import { DisassembleStockDto } from '../../dtos/stock-movement/disassemble-stock.dto';
import { StockMovementLineCreate } from './assemble-stock.use-case';
import { assertSufficient, resolveRequirements } from './stock-movement.util';

@Injectable()
export class DisassembleStockUseCase {
  private readonly logger = new Logger(DisassembleStockUseCase.name);

  constructor(
    private readonly itemRepository: IItemRepository,
    private readonly itemComponentRepository: IItemComponentRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(dto: DisassembleStockDto): Promise<StockMovementWithLines> {
    this.logger.log(
      `Disassembling ${dto.quantity} unit(s) of item ID ${dto.parentItemId}`,
    );

    const parent = await this.itemRepository.findById(dto.parentItemId);
    if (!parent) {
      throw new NotFoundException(`Item with ID ${dto.parentItemId} not found`);
    }
    if (parent.isDeleted) {
      throw new BadRequestException(
        `Item with ID ${dto.parentItemId} is deleted and cannot be disassembled`,
      );
    }

    const bom = await this.itemComponentRepository.findByParent(
      dto.parentItemId,
    );
    if (!bom || bom.length === 0) {
      throw new BadRequestException(
        'Item has no bill of materials; add components first',
      );
    }

    const requirements = resolveRequirements(bom, dto.quantity);
    const parentName = parent.name || `Item ${dto.parentItemId}`;

    return await this.prisma.$transaction(async (tx) => {
      const now = new Date();

      // Consume the parent units first: they must be fully covered by stock.
      const parentStocks = await tx.stock.findMany({
        where: { itemId: dto.parentItemId },
        orderBy: { id: 'asc' },
      });

      const available = parentStocks.reduce(
        (total, stock) => total + stock.quantity,
        0,
      );
      assertSufficient(parentName, available, dto.quantity);

      let remaining = dto.quantity;
      for (const stock of parentStocks) {
        if (remaining === 0) {
          break;
        }

        const take = Math.min(stock.quantity, remaining);
        if (take <= 0) {
          continue;
        }

        const result = await tx.stock.updateMany({
          where: { id: stock.id, quantity: { gte: take } },
          data: { quantity: { decrement: take } },
        });

        if (result.count !== 1) {
          // Someone else consumed this row in the meantime: roll back.
          throw new BadRequestException(
            `Stock for item ${parentName} changed while disassembling; please retry`,
          );
        }

        remaining -= take;
      }

      if (remaining > 0) {
        // Defensive: the availability check above should have caught this.
        throw new BadRequestException(
          `Insufficient stock for item ${parentName}. Required: ${dto.quantity}, Available: ${available}`,
        );
      }

      // Recovered component units land on the first stock row, or a new row.
      const lines: StockMovementLineCreate[] = [];

      for (const requirement of requirements) {
        const stocks = await tx.stock.findMany({
          where: { itemId: requirement.componentItemId },
          orderBy: { id: 'asc' },
        });

        if (stocks.length > 0) {
          const target = stocks[0];

          await tx.stock.update({
            where: { id: target.id },
            data: {
              quantity: { increment: requirement.quantity },
              lastRefilled: now,
            },
          });

          lines.push({
            componentItemId: requirement.componentItemId,
            quantity: requirement.quantity,
            stockId: target.id,
            quantityBefore: target.quantity,
            quantityAfter: target.quantity + requirement.quantity,
          });
          continue;
        }

        const created = await tx.stock.create({
          data: {
            itemId: requirement.componentItemId,
            quantity: requirement.quantity,
            refillAlert: false,
            lastRefilled: now,
          },
        });

        lines.push({
          componentItemId: requirement.componentItemId,
          quantity: requirement.quantity,
          stockId: created.id,
          quantityBefore: 0,
          quantityAfter: requirement.quantity,
        });
      }

      const movement = await tx.stockMovement.create({
        data: {
          type: StockMoveType.DISASSEMBLE,
          parentItemId: dto.parentItemId,
          quantity: dto.quantity,
          note: dto.note ?? null,
          createdBy: dto.createdBy ?? null,
          lines: { create: lines },
        },
        include: { lines: true, parentItem: true },
      });

      this.logger.log(
        `Disassembled ${dto.quantity} unit(s) of item ID ${dto.parentItemId} (movement ID: ${movement.id}, lines: ${movement.lines.length})`,
      );

      return movement;
    });
  }
}
