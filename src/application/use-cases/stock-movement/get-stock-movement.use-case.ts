import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  IStockMovementRepository,
  StockMovementWithLines,
} from '../../../domain/interfaces/repositories/stock-movement.repository.interface';

@Injectable()
export class GetStockMovementUseCase {
  private readonly logger = new Logger(GetStockMovementUseCase.name);

  constructor(
    private readonly stockMovementRepository: IStockMovementRepository,
  ) {}

  async execute(id: number): Promise<StockMovementWithLines> {
    this.logger.log(`Fetching stock movement with ID: ${id}`);

    const movement = await this.stockMovementRepository.findById(id);
    if (!movement) {
      this.logger.warn(`Stock movement with ID ${id} not found`);
      throw new NotFoundException(`Stock movement with ID ${id} not found`);
    }

    return movement;
  }
}
