import { Injectable } from '@nestjs/common';
import {
  Item,
  ItemUnit,
  ItemUnitStatus,
  Prisma,
} from '../../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  IItemUnitRepository,
  ItemUnitFilter,
} from '../../../domain/interfaces/repositories/item-unit.repository.interface';

@Injectable()
export class ItemUnitRepository implements IItemUnitRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createMany(itemId: number, serials: string[]): Promise<ItemUnit[]> {
    if (serials.length === 0) {
      return [];
    }

    await this.prisma.itemUnit.createMany({
      data: serials.map((serialNumber) => ({ itemId, serialNumber })),
    });

    return this.prisma.itemUnit.findMany({
      where: { itemId, serialNumber: { in: serials } },
      orderBy: { id: 'asc' },
    });
  }

  async findByItem(
    itemId: number,
    filter?: ItemUnitFilter,
  ): Promise<ItemUnit[]> {
    const where: Prisma.ItemUnitWhereInput = { itemId };

    if (filter?.status !== undefined) {
      where.status = filter.status;
    }
    if (filter?.parentUnitId !== undefined) {
      where.parentUnitId = filter.parentUnitId;
    }

    return this.prisma.itemUnit.findMany({
      where,
      skip: filter?.skip,
      take: filter?.take,
      orderBy: { id: 'asc' },
    });
  }

  async findById(id: number): Promise<(ItemUnit & { item: Item }) | null> {
    return this.prisma.itemUnit.findUnique({
      where: { id },
      include: { item: true },
    });
  }

  async findBySerials(itemId: number, serials: string[]): Promise<ItemUnit[]> {
    if (serials.length === 0) {
      return [];
    }

    return this.prisma.itemUnit.findMany({
      where: { itemId, serialNumber: { in: serials } },
      orderBy: { id: 'asc' },
    });
  }

  async countByStatus(
    itemId: number,
    status: ItemUnitStatus,
  ): Promise<number> {
    return this.prisma.itemUnit.count({ where: { itemId, status } });
  }

  async updateUnit(
    id: number,
    data: {
      status?: ItemUnitStatus;
      parentUnitId?: number | null;
      soldTransactionItemId?: number | null;
      remarks?: string | null;
    },
  ): Promise<ItemUnit> {
    return this.prisma.itemUnit.update({
      where: { id },
      data,
    });
  }

  async markSoldBySerials(
    itemId: number,
    serials: string[],
    transactionItemId: number,
  ): Promise<number> {
    if (serials.length === 0) {
      return 0;
    }

    const result = await this.prisma.itemUnit.updateMany({
      where: {
        itemId,
        serialNumber: { in: serials },
        status: ItemUnitStatus.IN_STOCK,
      },
      data: {
        status: ItemUnitStatus.SOLD,
        soldTransactionItemId: transactionItemId,
      },
    });

    return result.count;
  }

  async transitionStatus(
    id: number,
    from: ItemUnitStatus[],
    data: {
      status: ItemUnitStatus;
      parentUnitId?: number | null;
      soldTransactionItemId?: number | null;
      remarks?: string | null;
    },
  ): Promise<boolean> {
    const result = await this.prisma.itemUnit.updateMany({
      where: { id, status: { in: from } },
      data,
    });

    return result.count === 1;
  }
}
