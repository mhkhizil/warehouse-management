import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  ItemUnit,
  ItemUnitStatus,
} from '../../../generated/prisma/client';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import { IItemUnitRepository } from '../../../domain/interfaces/repositories/item-unit.repository.interface';

@Injectable()
export class ListUnitsUseCase {
  private readonly logger = new Logger(ListUnitsUseCase.name);

  constructor(
    private readonly itemRepository: IItemRepository,
    private readonly itemUnitRepository: IItemUnitRepository,
  ) {}

  async execute(itemId: number, status?: ItemUnitStatus): Promise<ItemUnit[]> {
    this.logger.log(`Listing units of item ID ${itemId}`);

    const item = await this.itemRepository.findById(itemId);
    if (!item) {
      throw new NotFoundException(`Item with ID ${itemId} not found`);
    }

    return this.itemUnitRepository.findByItem(itemId, { status });
  }
}
