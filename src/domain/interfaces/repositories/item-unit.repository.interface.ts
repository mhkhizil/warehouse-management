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
  markSoldBySerials(
    itemId: number,
    serials: string[],
    transactionItemId: number,
  ): Promise<number>;
}
