import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  IStockMovementRepository,
  StockMovementFilter,
  StockMovementWithLines,
} from '../../../domain/interfaces/repositories/stock-movement.repository.interface';

@Injectable()
export class StockMovementRepository implements IStockMovementRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: number): Promise<StockMovementWithLines | null> {
    return this.prisma.stockMovement.findUnique({
      where: { id },
      include: {
        lines: {
          orderBy: { id: 'asc' },
        },
        parentItem: true,
      },
    });
  }

  async findWithFilters(
    filter: StockMovementFilter,
  ): Promise<{ movements: StockMovementWithLines[]; total: number }> {
    const { type, parentItemId, skip = 0, take = 10 } = filter;

    const where: Prisma.StockMovementWhereInput = {
      ...(type !== undefined && { type }),
      ...(parentItemId !== undefined && { parentItemId }),
    };

    const [movements, total] = await Promise.all([
      this.prisma.stockMovement.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          lines: {
            orderBy: { id: 'asc' },
          },
          parentItem: true,
        },
      }),
      this.prisma.stockMovement.count({ where }),
    ]);

    return { movements, total };
  }
}
