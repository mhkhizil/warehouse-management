import { Stock } from '../../../generated/prisma/client';
import { IBaseRepository } from './base.repository.interface';

export type StockFilter = {
  refillAlert?: boolean;
  itemId?: number;
  minQuantity?: number;
  maxQuantity?: number;
  skip?: number;
  take?: number;
};

export interface IStockRepository extends IBaseRepository<Stock, number> {
  findByItemId(itemId: number): Promise<Stock | null>;
  findWithFilters(
    filter: StockFilter,
  ): Promise<{ stocks: Stock[]; total: number }>;
  updateQuantity(id: number, quantity: number): Promise<Stock>;
  /**
   * Applies a relative change atomically. Returns null when the guard fails
   * (i.e. the change would drive quantity below zero) or the row is gone.
   */
  incrementQuantity(id: number, delta: number): Promise<Stock | null>;
  findLowStock(threshold?: number): Promise<Stock[]>;
}
