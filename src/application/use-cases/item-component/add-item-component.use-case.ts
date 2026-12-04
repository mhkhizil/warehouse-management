import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import {
  IItemComponentRepository,
  ItemComponentWithItem,
} from '../../../domain/interfaces/repositories/item-component.repository.interface';
import { AddItemComponentDto } from '../../dtos/item/item-component.dto';
import { wouldCreateParentCycle } from '../item/item-hierarchy.util';

@Injectable()
export class AddItemComponentUseCase {
  private readonly logger = new Logger(AddItemComponentUseCase.name);

  constructor(
    private readonly itemRepository: IItemRepository,
    private readonly itemComponentRepository: IItemComponentRepository,
  ) {}

  async execute(
    parentItemId: number,
    addItemComponentDto: AddItemComponentDto,
  ): Promise<ItemComponentWithItem> {
    const { componentItemId, quantity, isOptional, sortOrder } =
      addItemComponentDto;

    this.logger.log(
      `Adding component ${componentItemId} to item ${parentItemId}`,
    );

    // Parent item must exist
    const parentItem = await this.itemRepository.findById(parentItemId);
    if (!parentItem) {
      this.logger.warn(`Parent item with ID ${parentItemId} not found`);
      throw new NotFoundException(
        `Parent item with ID ${parentItemId} not found`,
      );
    }

    // Component item must exist
    const componentItem = await this.itemRepository.findById(componentItemId);
    if (!componentItem) {
      this.logger.warn(`Component item with ID ${componentItemId} not found`);
      throw new NotFoundException(
        `Component item with ID ${componentItemId} not found`,
      );
    }

    // An item cannot be composed of itself
    if (parentItemId === componentItemId) {
      this.logger.warn(
        `Item with ID ${parentItemId} cannot be a component of itself`,
      );
      throw new BadRequestException(
        `Item with ID ${parentItemId} cannot be a component of itself`,
      );
    }

    // Guard against cycles in the bill of materials
    const createsCycle = await wouldCreateParentCycle(
      this.itemRepository,
      parentItemId,
      componentItemId,
    );
    if (createsCycle) {
      this.logger.warn(
        `Adding component ${componentItemId} to item ${parentItemId} would create a cycle`,
      );
      throw new BadRequestException(
        `Adding component item with ID ${componentItemId} to item with ID ${parentItemId} would create a cycle`,
      );
    }

    // The component must not already be part of this bill of materials
    const existingComponent = await this.itemComponentRepository.findOne(
      parentItemId,
      componentItemId,
    );
    if (existingComponent) {
      this.logger.warn(
        `Item ${componentItemId} is already a component of item ${parentItemId}`,
      );
      throw new BadRequestException(
        `Item with ID ${componentItemId} is already a component of item with ID ${parentItemId}`,
      );
    }

    const createdComponent = await this.itemComponentRepository.create({
      parentItemId,
      componentItemId,
      quantity: quantity ?? 1,
      isOptional: isOptional ?? false,
      sortOrder: sortOrder ?? 0,
    });

    this.logger.log(
      `Component ${componentItemId} added to item ${parentItemId} with ID: ${createdComponent.id}`,
    );
    return createdComponent;
  }
}
