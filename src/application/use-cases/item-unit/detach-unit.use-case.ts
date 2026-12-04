import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ItemUnit,
  ItemUnitStatus,
} from '../../../generated/prisma/client';
import { IItemUnitRepository } from '../../../domain/interfaces/repositories/item-unit.repository.interface';
import { PrismaService } from '../../../infrastructure/persistence/prisma/prisma.service';
import { incrementStock } from './item-unit-stock.util';

@Injectable()
export class DetachUnitUseCase {
  private readonly logger = new Logger(DetachUnitUseCase.name);

  constructor(
    private readonly itemUnitRepository: IItemUnitRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(id: number): Promise<ItemUnit> {
    this.logger.log(`Detaching unit ${id}`);

    const unit = await this.itemUnitRepository.findById(id);
    if (!unit) {
      throw new NotFoundException(`Item unit with ID ${id} not found`);
    }
    if (unit.status !== ItemUnitStatus.INSTALLED) {
      throw new BadRequestException(
        `Item unit with ID ${id} is not installed (status: ${unit.status})`,
      );
    }

    return await this.prisma.$transaction(async (tx) => {
      const transitioned = await this.itemUnitRepository.transitionStatus(
        unit.id,
        [ItemUnitStatus.INSTALLED],
        { status: ItemUnitStatus.IN_STOCK, parentUnitId: null },
      );

      if (!transitioned) {
        throw new BadRequestException(
          `Item unit with ID ${unit.id} was modified concurrently; please retry`,
        );
      }

      await incrementStock(tx, unit.itemId, 1);

      const updated =
        (await this.itemUnitRepository.findById(unit.id)) ?? unit;

      this.logger.log(`Unit ${unit.id} (${unit.serialNumber}) detached`);
      return updated;
    });
  }
}
