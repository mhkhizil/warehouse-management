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
import { AssembleStockDto } from '../../dtos/stock-movement/assemble-stock.dto';
import { wouldCreateParentCycle } from '../item/item-hierarchy.util';
import {
  BomLineLike,
  StockRequirement,
  assertSufficient,
  resolveRequirements,
} from './stock-movement.util';

/** Payload for one `StockMovementLine` created alongside the movement. */
export type StockMovementLineCreate = {
  componentItemId: number;
  quantity: number;
  stockId: number;
  quantityBefore: number;
  quantityAfter: number;
};

@Injectable()
export class AssembleStockUseCase {
  private readonly logger = new Logger(AssembleStockUseCase.name);

  constructor(
    private readonly itemRepository: IItemRepository,
    private readonly itemComponentRepository: IItemComponentRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(dto: AssembleStockDto): Promise<StockMovementWithLines> {
    this.logger.log(
      `Assembling ${dto.quantity} unit(s) of item ID ${dto.parentItemId}`,
    );

    const parent = await this.itemRepository.findById(dto.parentItemId);
    if (!parent) {
      throw new NotFoundException(`Item with ID ${dto.parentItemId} not found`);
    }
    if (parent.isDeleted) {
      throw new BadRequestException(
        `Item with ID ${dto.parentItemId} is deleted and cannot be assembled`,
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

    const requirements = resolveRequirements(bom, dto.quantity, dto.components);
    const componentNames = this.buildComponentNameMap(bom);
    await this.assertNoHierarchyCycles(dto.parentItemId, requirements);

    return await this.prisma.$transaction(async (tx) => {
      const lines: StockMovementLineCreate[] = [];

      // Consume every requirement from stock, oldest rows first, with guarded
      // updates so a concurrent movement can never drive a row negative.
      for (const requirement of requirements) {
        const required = requirement.quantity;
        const componentName = this.componentName(
          componentNames,
          requirement.componentItemId,
        );

        const stocks = await tx.stock.findMany({
          where: { itemId: requirement.componentItemId },
          orderBy: { id: 'asc' },
        });

        const available = stocks.reduce(
          (total, stock) => total + stock.quantity,
          0,
        );
        assertSufficient(componentName, available, required);

        let remaining = required;
        for (const stock of stocks) {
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
              `Stock for item ${componentName} changed while assembling; please retry`,
            );
          }

          lines.push({
            componentItemId: requirement.componentItemId,
            quantity: take,
            stockId: stock.id,
            quantityBefore: stock.quantity,
            quantityAfter: stock.quantity - take,
          });

          remaining -= take;
        }

        if (remaining > 0) {
          // Defensive: the availability check above should have caught this.
          throw new BadRequestException(
            `Insufficient stock for item ${componentName}. Required: ${required}, Available: ${available}`,
          );
        }
      }

      // Produced parent units land on the first stock row, or a fresh row.
      const now = new Date();
      const parentStocks = await tx.stock.findMany({
        where: { itemId: dto.parentItemId },
        orderBy: { id: 'asc' },
      });

      if (parentStocks.length > 0) {
        await tx.stock.update({
          where: { id: parentStocks[0].id },
          data: {
            quantity: { increment: dto.quantity },
            lastRefilled: now,
          },
        });
      } else {
        await tx.stock.create({
          data: {
            itemId: dto.parentItemId,
            quantity: dto.quantity,
            refillAlert: false,
            lastRefilled: now,
          },
        });
      }

      const movement = await tx.stockMovement.create({
        data: {
          type: StockMoveType.ASSEMBLE,
          parentItemId: dto.parentItemId,
          quantity: dto.quantity,
          note: dto.note ?? null,
          createdBy: dto.createdBy ?? null,
          lines: { create: lines },
        },
        include: { lines: true, parentItem: true },
      });

      this.logger.log(
        `Assembled ${dto.quantity} unit(s) of item ID ${dto.parentItemId} (movement ID: ${movement.id}, lines: ${movement.lines.length})`,
      );

      return movement;
    });
  }

  private buildComponentNameMap(bom: BomLineLike[]): Map<number, string> {
    return new Map(
      bom.map((line) => [
        line.componentItemId,
        line.componentItem?.name ?? `Component ${line.componentItemId}`,
      ]),
    );
  }

  private componentName(
    names: Map<number, string>,
    componentItemId: number,
  ): string {
    return names.get(componentItemId) ?? `Component ${componentItemId}`;
  }

  private async assertNoHierarchyCycles(
    parentItemId: number,
    requirements: StockRequirement[],
  ): Promise<void> {
    for (const requirement of requirements) {
      const createsCycle = await wouldCreateParentCycle(
        this.itemRepository,
        parentItemId,
        requirement.componentItemId,
      );

      if (createsCycle) {
        throw new BadRequestException(
          `Component item ${requirement.componentItemId} cannot be used to assemble item ${parentItemId} because it would create a cycle in the item hierarchy`,
        );
      }
    }
  }
}
