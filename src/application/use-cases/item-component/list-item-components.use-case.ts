import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import { IStockRepository } from '../../../domain/interfaces/repositories/stock.repository.interface';
import {
  IItemComponentRepository,
  ItemComponentWithItem,
} from '../../../domain/interfaces/repositories/item-component.repository.interface';

export type ItemComponentWithOnHand = ItemComponentWithItem & {
  onHand: number;
};

@Injectable()
export class ListItemComponentsUseCase {
  private readonly logger = new Logger(ListItemComponentsUseCase.name);

  constructor(
    private readonly itemRepository: IItemRepository,
    private readonly itemComponentRepository: IItemComponentRepository,
    private readonly stockRepository: IStockRepository,
  ) {}

  async execute(parentItemId: number): Promise<ItemComponentWithOnHand[]> {
    this.logger.log(`Fetching components of item ${parentItemId}`);

    // Parent item must exist
    const parentItem = await this.itemRepository.findById(parentItemId);
    if (!parentItem) {
      this.logger.warn(`Parent item with ID ${parentItemId} not found`);
      throw new NotFoundException(
        `Parent item with ID ${parentItemId} not found`,
      );
    }

    const components =
      await this.itemComponentRepository.findByParent(parentItemId);

    return Promise.all(
      components.map(async (component) => {
        const stock = await this.stockRepository.findByItemId(
          component.componentItemId,
        );

        return {
          ...component,
          onHand: stock?.quantity ?? 0,
        };
      }),
    );
  }
}
