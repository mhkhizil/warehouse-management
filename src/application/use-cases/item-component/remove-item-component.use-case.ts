import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import { IItemComponentRepository } from '../../../domain/interfaces/repositories/item-component.repository.interface';

@Injectable()
export class RemoveItemComponentUseCase {
  private readonly logger = new Logger(RemoveItemComponentUseCase.name);

  constructor(
    private readonly itemRepository: IItemRepository,
    private readonly itemComponentRepository: IItemComponentRepository,
  ) {}

  async execute(
    parentItemId: number,
    componentItemId: number,
  ): Promise<boolean> {
    this.logger.log(
      `Removing component ${componentItemId} from item ${parentItemId}`,
    );

    // Parent item must exist
    const parentItem = await this.itemRepository.findById(parentItemId);
    if (!parentItem) {
      this.logger.warn(`Parent item with ID ${parentItemId} not found`);
      throw new NotFoundException(
        `Parent item with ID ${parentItemId} not found`,
      );
    }

    const removed = await this.itemComponentRepository.remove(
      parentItemId,
      componentItemId,
    );
    if (!removed) {
      this.logger.warn(
        `Component ${componentItemId} not found for item ${parentItemId}`,
      );
      throw new NotFoundException(
        `Component with item ID ${componentItemId} not found for item with ID ${parentItemId}`,
      );
    }

    this.logger.log(
      `Component ${componentItemId} removed from item ${parentItemId}`,
    );
    return true;
  }
}
