import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { IItemUnitRepository } from '../../../domain/interfaces/repositories/item-unit.repository.interface';

@Injectable()
export class GetUnitUseCase {
  private readonly logger = new Logger(GetUnitUseCase.name);

  constructor(private readonly itemUnitRepository: IItemUnitRepository) {}

  async execute(id: number) {
    this.logger.log(`Fetching unit with ID ${id}`);

    const unit = await this.itemUnitRepository.findById(id);
    if (!unit) {
      throw new NotFoundException(`Item unit with ID ${id} not found`);
    }

    return unit;
  }
}
