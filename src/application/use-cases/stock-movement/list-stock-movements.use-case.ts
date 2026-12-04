import { Injectable, Logger } from '@nestjs/common';
import {
  IStockMovementRepository,
  StockMovementFilter,
  StockMovementWithLines,
} from '../../../domain/interfaces/repositories/stock-movement.repository.interface';

@Injectable()
export class ListStockMovementsUseCase {
  private readonly logger = new Logger(ListStockMovementsUseCase.name);

  constructor(
    private readonly stockMovementRepository: IStockMovementRepository,
  ) {}

  async execute(
    filter: StockMovementFilter,
  ): Promise<{ movements: StockMovementWithLines[]; total: number }> {
    this.logger.log('Fetching stock movements with filters');
    return await this.stockMovementRepository.findWithFilters(filter);
  }
}
