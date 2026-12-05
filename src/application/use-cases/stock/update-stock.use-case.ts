import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Stock } from '../../../generated/prisma/client';
import { IStockRepository } from '../../../domain/interfaces/repositories/stock.repository.interface';
import { UpdateStockDto } from '../../dtos/stock/update-stock.dto';

@Injectable()
export class UpdateStockUseCase {
  private readonly logger = new Logger(UpdateStockUseCase.name);

  constructor(private readonly stockRepository: IStockRepository) {}

  async execute(id: number, updateStockDto: UpdateStockDto): Promise<Stock> {
    this.logger.log(`Updating stock with ID: ${id}`);

    // Check if stock exists
    const stock = await this.stockRepository.findById(id);
    if (!stock) {
      this.logger.warn(`Stock with ID ${id} not found`);
      throw new NotFoundException(`Stock with ID ${id} not found`);
    }

    // Relative adjustment: applied atomically with a guard so concurrent
    // changes are never lost and stock can never go negative.
    if (updateStockDto.quantityChange !== undefined) {
      const updated = await this.stockRepository.incrementQuantity(
        id,
        updateStockDto.quantityChange,
      );

      if (!updated) {
        this.logger.warn(
          `Cannot apply stock change ${updateStockDto.quantityChange} to stock ID ${id}: would go below zero or the row changed concurrently`,
        );
        throw new BadRequestException(
          `Cannot reduce stock quantity below zero (requested change: ${updateStockDto.quantityChange})`,
        );
      }

      return updated;
    }

    // If quantity is provided directly, update it
    if (updateStockDto.quantity !== undefined) {
      // Prevent negative stock
      if (updateStockDto.quantity < 0) {
        this.logger.warn(
          `Cannot set stock quantity below zero. Requested: ${updateStockDto.quantity}`,
        );
        throw new BadRequestException(
          `Cannot set stock quantity below zero. Requested: ${updateStockDto.quantity}`,
        );
      }
    }

    // Apply other updates (and also quantity if directly specified)
    const updatedStock = await this.stockRepository.update(id, {
      ...updateStockDto,
      lastRefilled:
        updateStockDto.quantity !== undefined ? new Date() : stock.lastRefilled,
    });

    this.logger.log(`Stock with ID ${id} updated successfully`);
    return updatedStock;
  }
}
