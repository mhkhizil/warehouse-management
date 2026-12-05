import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  Item,
  ItemTrackingMode,
  ItemUnit,
  ItemUnitStatus,
} from '../../../generated/prisma/client';
import { IItemUnitRepository } from '../../../domain/interfaces/repositories/item-unit.repository.interface';
import { IItemComponentRepository } from '../../../domain/interfaces/repositories/item-component.repository.interface';
import { PrismaService } from '../../../infrastructure/persistence/prisma/prisma.service';
import { InstallUnitDto } from '../../dtos/item-unit/install-unit.dto';
import { decrementStockGuarded } from './item-unit-stock.util';

@Injectable()
export class InstallUnitUseCase {
  private readonly logger = new Logger(InstallUnitUseCase.name);

  constructor(
    private readonly itemUnitRepository: IItemUnitRepository,
    private readonly itemComponentRepository: IItemComponentRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(id: number, dto: InstallUnitDto): Promise<ItemUnit> {
    this.logger.log(`Installing unit ${id} into unit ${dto.parentUnitId}`);

    const unit = await this.itemUnitRepository.findById(id);
    if (!unit) {
      throw new NotFoundException(`Item unit with ID ${id} not found`);
    }
    if (unit.status !== ItemUnitStatus.IN_STOCK) {
      throw new BadRequestException(
        `Item unit with ID ${id} is not in stock (status: ${unit.status})`,
      );
    }

    const parent = await this.itemUnitRepository.findById(dto.parentUnitId);
    if (!parent) {
      throw new NotFoundException(
        `Parent item unit with ID ${dto.parentUnitId} not found`,
      );
    }
    if (parent.status !== ItemUnitStatus.IN_STOCK) {
      throw new BadRequestException(
        `Parent item unit with ID ${parent.id} is not in stock (status: ${parent.status})`,
      );
    }
    if (parent.item.trackingMode !== ItemTrackingMode.SERIAL) {
      throw new BadRequestException(
        `Parent item with ID ${parent.itemId} is not serialized; enable SERIAL tracking first`,
      );
    }

    await this.assertPartOfBillOfMaterials(unit, parent.itemId);

    return await this.prisma.$transaction(async (tx) => {
      const transitioned = await this.itemUnitRepository.transitionStatus(
        unit.id,
        [ItemUnitStatus.IN_STOCK],
        { status: ItemUnitStatus.INSTALLED, parentUnitId: parent.id },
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
        `Insufficient stock for component item ${unit.itemId}; cannot install unit ${unit.serialNumber}`,
      );

      const updated =
        (await this.itemUnitRepository.findById(unit.id)) ?? unit;

      this.logger.log(
        `Unit ${unit.id} (${unit.serialNumber}) installed into unit ${parent.id} (${parent.serialNumber})`,
      );
      return updated;
    });
  }

  private async assertPartOfBillOfMaterials(
    unit: ItemUnit & { item: Item },
    parentItemId: number,
  ): Promise<void> {
    const bom = await this.itemComponentRepository.findByParent(parentItemId);
    const isComponent = bom.some(
      (line) => line.componentItemId === unit.itemId,
    );

    if (!isComponent) {
      throw new BadRequestException(
        `Item with ID ${unit.itemId} is not a component of item with ID ${parentItemId}; add it to the bill of materials first`,
      );
    }
  }
}
