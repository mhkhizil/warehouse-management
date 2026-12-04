import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Item, ItemTrackingMode, ItemUnitStatus } from '../../../generated/prisma/client';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import { IStockRepository } from '../../../domain/interfaces/repositories/stock.repository.interface';
import { IItemUnitRepository } from '../../../domain/interfaces/repositories/item-unit.repository.interface';
import { ITEM_UNIT_REPOSITORY } from '../../../domain/constants/repository.tokens';
import { UpdateItemDto } from '../../dtos/item/update-item.dto';
import { wouldCreateParentCycle } from './item-hierarchy.util';

@Injectable()
export class UpdateItemUseCase {
  private readonly logger = new Logger(UpdateItemUseCase.name);

  constructor(
    private readonly itemRepository: IItemRepository,
    private readonly stockRepository: IStockRepository,
    @Inject(ITEM_UNIT_REPOSITORY)
    private readonly itemUnitRepository: IItemUnitRepository,
  ) {}

  async execute(id: number, updateItemDto: UpdateItemDto): Promise<Item> {
    this.logger.log(`Updating item with ID: ${id}`);

    // Check if item exists
    const item = await this.itemRepository.findById(id);
    if (!item) {
      this.logger.warn(`Item with ID ${id} not found`);
      throw new NotFoundException(`Item with ID ${id} not found`);
    }

    // Check if updating name and it's already in use
    if (updateItemDto.name && updateItemDto.name !== item.name) {
      const existingItemWithName = await this.itemRepository.findByName(
        updateItemDto.name,
      );
      if (existingItemWithName && existingItemWithName.id !== id) {
        this.logger.warn(`Item with name ${updateItemDto.name} already exists`);
        throw new BadRequestException(
          `Item with name ${updateItemDto.name} already exists`,
        );
      }
    }

    // Check if updating parent item ID and it exists
    if (
      updateItemDto.parentItemId &&
      updateItemDto.parentItemId !== item.parentItemId
    ) {
      // Prevent any circular reference (not just self-parenting): A -> B -> A
      // would otherwise create an infinite hierarchy / BOM cycle.
      if (
        await wouldCreateParentCycle(
          this.itemRepository,
          updateItemDto.parentItemId,
          id,
        )
      ) {
        this.logger.warn(
          `Setting parent ${updateItemDto.parentItemId} on item ${id} would create a cycle`,
        );
        throw new BadRequestException('Item hierarchy cannot be circular');
      }
    }

    // Enforce tracking-mode transition guards
    await this.assertTrackingModeTransition(id, item, updateItemDto);

    // Extract stock quantity change if provided
    const { stockQuantity, ...itemUpdateData } = updateItemDto;

    // Update item data
    const updatedItem = await this.itemRepository.update(id, itemUpdateData);

    // Update stock quantity if provided
    if (stockQuantity !== undefined) {
      // Use type assertion to inform TypeScript that item has a 'stock' property
      const itemWithStock = item as Item & {
        stock?: { id: number; quantity: number }[];
      };
      const stock = itemWithStock.stock?.[0];
      if (stock) {
        await this.stockRepository.update(stock.id, {
          quantity: stockQuantity,
          lastRefilled: new Date(),
        });
      } else {
        // Create new stock entry if one doesn't exist
        await this.stockRepository.create({
          itemId: id,
          quantity: stockQuantity,
          lastRefilled: new Date(),
        });
      }
    }

    this.logger.log(`Item with ID ${id} updated successfully`);
    return updatedItem;
  }

  /**
   * Guard the QUANTITY <-> SERIAL transitions so aggregate stock and the
   * serialized units never disagree.
   */
  private async assertTrackingModeTransition(
    id: number,
    item: Item,
    updateItemDto: UpdateItemDto,
  ): Promise<void> {
    const nextTrackingMode = updateItemDto.trackingMode;

    if (!nextTrackingMode || nextTrackingMode === item.trackingMode) {
      return;
    }

    if (nextTrackingMode === ItemTrackingMode.SERIAL) {
      const currentStock = await this.stockRepository.findByItemId(id);
      if ((currentStock?.quantity ?? 0) > 0) {
        this.logger.warn(
          `Cannot enable SERIAL tracking for item ${id} while stock is ${currentStock?.quantity}`,
        );
        throw new BadRequestException(
          'Set stock to 0 (or create units for existing stock) before enabling SERIAL tracking',
        );
      }
      return;
    }

    const [inStockUnits, installedUnits] = await Promise.all([
      this.itemUnitRepository.countByStatus(id, ItemUnitStatus.IN_STOCK),
      this.itemUnitRepository.countByStatus(id, ItemUnitStatus.INSTALLED),
    ]);

    if (inStockUnits + installedUnits > 0) {
      this.logger.warn(
        `Cannot disable SERIAL tracking for item ${id}: ${inStockUnits} in stock, ${installedUnits} installed`,
      );
      throw new BadRequestException(
        'All serialized units must be sold/scrapped before switching to QUANTITY',
      );
    }
  }
}
