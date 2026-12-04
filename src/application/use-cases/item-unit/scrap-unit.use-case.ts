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
import { ScrapUnitDto } from '../../dtos/item-unit/scrap-unit.dto';
import { decrementStockGuarded } from './item-unit-stock.util';

@Injectable()
export class ScrapUnitUseCase {
  private readonly logger = new Logger(ScrapUnitUseCase.name);

  constructor(
    private readonly itemUnitRepository: IItemUnitRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(id: number, dto: ScrapUnitDto): Promise<ItemUnit> {
    this.logger.log(`Scrapping unit ${id}`);

    const unit = await this.itemUnitRepository.findById(id);
    if (!unit) {
      throw new NotFoundException(`Item unit with ID ${id} not found`);
    }
    if (unit.status !== ItemUnitStatus.IN_STOCK) {
      throw new BadRequestException(
        `Item unit with ID ${id} is not in stock (status: ${unit.status})`,
      );
    }

    const remarks = this.mergeRemarks(unit.remarks, dto.reason);

    return await this.prisma.$transaction(async (tx) => {
      const transitioned = await this.itemUnitRepository.transitionStatus(
        unit.id,
        [ItemUnitStatus.IN_STOCK],
        { status: ItemUnitStatus.SCRAPPED, remarks },
      );

      if (!transitioned) {
        throw new BadRequestException(
          `Item unit with ID ${unit.id} was modified concurrently; please retry`,
        );
      }

      await decrementStockGuarded(
        tx,
        unit.itemId,
        1,
        `Insufficient stock for item ${unit.itemId}; cannot scrap unit ${unit.serialNumber}`,
      );

      const updated =
        (await this.itemUnitRepository.findById(unit.id)) ?? unit;

      this.logger.log(`Unit ${unit.id} (${unit.serialNumber}) scrapped`);
      return updated;
    });
  }

  private mergeRemarks(remarks: string | null, reason?: string): string | null {
    const trimmed = reason?.trim();
    if (!trimmed) {
      return remarks ?? null;
    }

    return remarks ? `${remarks} | ${trimmed}` : trimmed;
  }
}
