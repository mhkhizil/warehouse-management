import { Injectable } from '@nestjs/common';
import { ItemComponent } from '../../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  IItemComponentRepository,
  ItemComponentWithItem,
} from '../../../domain/interfaces/repositories/item-component.repository.interface';

@Injectable()
export class ItemComponentRepository implements IItemComponentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Partial<ItemComponent>): Promise<ItemComponentWithItem> {
    return this.prisma.itemComponent.create({
      data: data as any,
      include: {
        componentItem: true,
      },
    });
  }

  async findByParent(parentItemId: number): Promise<ItemComponentWithItem[]> {
    return this.prisma.itemComponent.findMany({
      where: { parentItemId },
      include: {
        componentItem: true,
      },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
  }

  async findOne(
    parentItemId: number,
    componentItemId: number,
  ): Promise<ItemComponent | null> {
    return this.prisma.itemComponent.findUnique({
      where: {
        parentItemId_componentItemId: { parentItemId, componentItemId },
      },
    });
  }

  async remove(
    parentItemId: number,
    componentItemId: number,
  ): Promise<boolean> {
    const result = await this.prisma.itemComponent.deleteMany({
      where: { parentItemId, componentItemId },
    });

    return result.count > 0;
  }
}
