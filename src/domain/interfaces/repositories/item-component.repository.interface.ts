import { Item, ItemComponent } from '../../../generated/prisma/client';

/**
 * A bill-of-materials line with its component item joined.
 */
export type ItemComponentWithItem = ItemComponent & { componentItem: Item };

export interface IItemComponentRepository {
  create(data: Partial<ItemComponent>): Promise<ItemComponentWithItem>;
  findByParent(parentItemId: number): Promise<ItemComponentWithItem[]>;
  findOne(
    parentItemId: number,
    componentItemId: number,
  ): Promise<ItemComponent | null>;
  remove(parentItemId: number, componentItemId: number): Promise<boolean>;
}
