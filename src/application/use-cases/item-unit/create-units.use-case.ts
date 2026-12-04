import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ItemTrackingMode,
  ItemUnit,
} from '../../../generated/prisma/client';
import { IItemRepository } from '../../../domain/interfaces/repositories/item.repository.interface';
import { IItemUnitRepository } from '../../../domain/interfaces/repositories/item-unit.repository.interface';
import { PrismaService } from '../../../infrastructure/persistence/prisma/prisma.service';
import { CreateItemUnitsDto } from '../../dtos/item-unit/create-item-units.dto';
import { incrementStock } from './item-unit-stock.util';

@Injectable()
export class CreateItemUnitsUseCase {
  private readonly logger = new Logger(CreateItemUnitsUseCase.name);

  constructor(
    private readonly itemRepository: IItemRepository,
    private readonly itemUnitRepository: IItemUnitRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(itemId: number, dto: CreateItemUnitsDto): Promise<ItemUnit[]> {
    this.logger.log(
      `Registering ${dto.serials.length} serialized unit(s) of item ID ${itemId}`,
    );

    const item = await this.itemRepository.findById(itemId);
    if (!item) {
      throw new NotFoundException(`Item with ID ${itemId} not found`);
    }

    if (item.trackingMode !== ItemTrackingMode.SERIAL) {
      throw new BadRequestException(
        `Item with ID ${itemId} is not serialized; enable SERIAL tracking first`,
      );
    }

    const existing = await this.itemUnitRepository.findBySerials(
      itemId,
      dto.serials,
    );
    if (existing.length > 0) {
      throw new BadRequestException(
        `Serial number(s) already registered for item ${itemId}: ${existing
          .map((unit) => unit.serialNumber)
          .join(', ')}`,
      );
    }

    return await this.prisma.$transaction(async (tx) => {
      const units = await this.itemUnitRepository.createMany(
        itemId,
        dto.serials,
      );

      await incrementStock(tx, itemId, dto.serials.length);

      this.logger.log(
        `Registered ${units.length} serialized unit(s) of item ID ${itemId}`,
      );
      return units;
    });
  }
}
