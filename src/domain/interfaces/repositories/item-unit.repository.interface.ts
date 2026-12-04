import { Item, ItemUnit, ItemUnitStatus } from '../../../generated/prisma/client';

export type ItemUnitFilter = {
  status?: ItemUnitStatus;
  parentUnitId?: number | null;
  skip?: number;
  take?: number;
};

export interface IItemUnitRepository {
  createMany(itemId: number, serials: string[]): Promise<ItemUnit[]>;
  findByItem(itemId: number, filter?: ItemUnitFilter): Promise<ItemUnit[]>;
  findById(id: number): Promise<(ItemUnit & { item: Item }) | null>;
  findBySerials(itemId: number, serials: string[]): Promise<ItemUnit[]>;
  countByStatus(itemId: number, status: ItemUnitStatus): Promise<number>;
  updateUnit(
    id: number,
    data: {
      status?: ItemUnitStatus;
      parentUnitId?: number | null;
      soldTransactionItemId?: number | null;
      remarks?: string | null;
    },
  ): Promise<ItemUnit>;
  /**
   * Conditional state transition: applies only when the unit is currently in one
   * of `from`. Returns false when the guard fails (concurrent change), so the
   * caller can roll back instead of acting twice.
   */
  transitionStatus(
    id: number,
    from: ItemUnitStatus[],
    data: {
      status: ItemUnitStatus;
      parentUnitId?: number | null;
      soldTransactionItemId?: number | null;
      remarks?: string | null;
    },
  ): Promise<boolean>;
  markSoldBySerials(
    itemId: number,
    serials: string[],
    transactionItemId: number,
  ): Promise<number>;
}
