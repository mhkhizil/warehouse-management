import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import { IStockRepository } from '../../../domain/interfaces/repositories/stock.repository.interface';
import { IItemComponentRepository } from '../../../domain/interfaces/repositories/item-component.repository.interface';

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
  onHand: number;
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
    const onHand = parentStock?.quantity ?? 0;

    const components =
      await this.itemComponentRepository.findByParent(parentItemId);

    const availabilityComponents: ItemAvailabilityComponent[] =
      await Promise.all(
        components.map(async (component) => {
          const componentStock = await this.stockRepository.findByItemId(
            component.componentItemId,
          );
          const componentOnHand = componentStock?.quantity ?? 0;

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
      onHand,
      buildableFromParts,
      effectiveAvailable,
      components: availabilityComponents,
    };
  }
}
