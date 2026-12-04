import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ItemTrackingMode, ItemUnitStatus } from '../../../generated/prisma/client';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import { IStockRepository } from '../../../domain/interfaces/repositories/stock.repository.interface';
import { IItemComponentRepository } from '../../../domain/interfaces/repositories/item-component.repository.interface';
import { IItemUnitRepository } from '../../../domain/interfaces/repositories/item-unit.repository.interface';

export type ItemAvailabilityComponent = {
  componentItemId: number;
  name: string;
  requiredPerUnit: number;
  isOptional: boolean;
  onHand: number;
  buildable: number;
};

export type ItemAvailability = {
  parentItemId: number;
  trackingMode: ItemTrackingMode;
  onHand: number;
  inStockUnits: number;
  drift: number;
  buildableFromParts: number;
  effectiveAvailable: number;
  components: ItemAvailabilityComponent[];
};

@Injectable()
export class GetItemAvailabilityUseCase {
  private readonly logger = new Logger(GetItemAvailabilityUseCase.name);

  constructor(
    private readonly itemRepository: IItemRepository,
    private readonly itemComponentRepository: IItemComponentRepository,
    private readonly stockRepository: IStockRepository,
    private readonly itemUnitRepository: IItemUnitRepository,
  ) {}

  async execute(parentItemId: number): Promise<ItemAvailability> {
    this.logger.log(`Calculating availability for item ${parentItemId}`);

    // Parent item must exist
    const parentItem = await this.itemRepository.findById(parentItemId);
    if (!parentItem) {
      this.logger.warn(`Parent item with ID ${parentItemId} not found`);
      throw new NotFoundException(
        `Parent item with ID ${parentItemId} not found`,
      );
    }

    const parentStock = await this.stockRepository.findByItemId(parentItemId);
    const stockQuantity = parentStock?.quantity ?? 0;
    const trackingMode =
      parentItem.trackingMode ?? ItemTrackingMode.QUANTITY;
    const isSerial = trackingMode === ItemTrackingMode.SERIAL;

    // SERIAL items are counted by their physical units, QUANTITY items by the
    // aggregate stock row. `drift` surfaces any disagreement between the two.
    const inStockUnits = isSerial
      ? await this.itemUnitRepository.countByStatus(
          parentItemId,
          ItemUnitStatus.IN_STOCK,
        )
      : 0;
    const onHand = isSerial ? inStockUnits : stockQuantity;
    const drift = isSerial ? stockQuantity - inStockUnits : 0;

    const components =
      await this.itemComponentRepository.findByParent(parentItemId);

    const availabilityComponents: ItemAvailabilityComponent[] =
      await Promise.all(
        components.map(async (component) => {
          const componentIsSerial =
            component.componentItem?.trackingMode === ItemTrackingMode.SERIAL;

          const componentOnHand = componentIsSerial
            ? await this.itemUnitRepository.countByStatus(
                component.componentItemId,
                ItemUnitStatus.IN_STOCK,
              )
            : ((await this.stockRepository.findByItemId(
                component.componentItemId,
              ))?.quantity ?? 0);

          // `quantity` is validated to be >= 1 by the API; fall back to 1 so a
          // pre-existing zero quantity cannot produce Infinity here.
          const requiredPerUnit = component.quantity || 1;

          return {
            componentItemId: component.componentItemId,
            name: component.componentItem.name,
            requiredPerUnit,
            isOptional: component.isOptional,
            onHand: componentOnHand,
            buildable: Math.floor(componentOnHand / requiredPerUnit),
          };
        }),
      );

    const requiredComponents = availabilityComponents.filter(
      (component) => !component.isOptional,
    );

    const buildableFromParts =
      requiredComponents.length === 0
        ? 0
        : Math.min(
            ...requiredComponents.map((component) => component.buildable),
          );

    const effectiveAvailable = onHand + buildableFromParts;

    this.logger.log(
      `Availability for item ${parentItemId}: onHand=${onHand}, buildable=${buildableFromParts}, effective=${effectiveAvailable}`,
    );

    return {
      parentItemId,
      trackingMode,
      onHand,
      inStockUnits,
      drift,
      buildableFromParts,
      effectiveAvailable,
      components: availabilityComponents,
    };
  }
}
