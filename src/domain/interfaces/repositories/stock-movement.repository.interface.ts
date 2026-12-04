import {
  Item,
  StockMoveType,
  StockMovement,
  StockMovementLine,
} from '../../../generated/prisma/client';

/**
 * A stock movement together with its component lines and (optionally) the
 * parent item it was assembled/disassembled from.
 */
export type StockMovementWithLines = StockMovement & {
  lines: StockMovementLine[];
  parentItem?: Item;
};

export type StockMovementFilter = {
  type?: StockMoveType;
  parentItemId?: number;
  skip?: number;
  take?: number;
};

export interface IStockMovementRepository {
  findById(id: number): Promise<StockMovementWithLines | null>;
  findWithFilters(
    filter: StockMovementFilter,
  ): Promise<{ movements: StockMovementWithLines[]; total: number }>;
}
