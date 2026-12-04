import { Item } from '../../../generated/prisma/client';
import { IBaseRepository } from './base.repository.interface';

export type ItemFilter = {
  name?: string;
  brand?: string;
  type?: string;
  isSellable?: boolean;
  /** Exact parent filter. Use null to fetch only top-level items. */
  parentItemId?: number | null;
  /** Convenience flag equivalent to parentItemId: null */
  topLevelOnly?: boolean;
  skip?: number;
  take?: number;
};

export interface IItemRepository extends IBaseRepository<Item, number> {
  findByName(name: string): Promise<Item | null>;
  findWithFilters(
    filter: ItemFilter,
  ): Promise<{ items: Item[]; total: number }>;
  findSubItems(parentItemId: number): Promise<Item[]>;
}
