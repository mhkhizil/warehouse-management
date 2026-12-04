import { Module } from '@nestjs/common';
import { RepositoriesModule } from '../../infrastructure/persistence/repositories/repositories.module';
import { PrismaService } from '../../infrastructure/persistence/prisma/prisma.service';
import { ItemUnitRepository } from '../../infrastructure/persistence/repositories/item-unit.repository';
import { ItemUnitsController } from '../controller/item-units.controller';
import { CreateItemUnitsUseCase } from '../use-cases/item-unit/create-units.use-case';
import { ListUnitsUseCase } from '../use-cases/item-unit/list-units.use-case';
import { GetUnitUseCase } from '../use-cases/item-unit/get-unit.use-case';
import { InstallUnitUseCase } from '../use-cases/item-unit/install-unit.use-case';
import { DetachUnitUseCase } from '../use-cases/item-unit/detach-unit.use-case';
import { ScrapUnitUseCase } from '../use-cases/item-unit/scrap-unit.use-case';
import {
  ITEM_COMPONENT_REPOSITORY,
  ITEM_REPOSITORY,
  ITEM_UNIT_REPOSITORY,
} from '../../domain/constants/repository.tokens';

@Module({
  imports: [RepositoriesModule],
  controllers: [ItemUnitsController],
  providers: [
    {
      provide: ITEM_UNIT_REPOSITORY,
      useFactory: (prisma: PrismaService) => new ItemUnitRepository(prisma),
      inject: [PrismaService],
    },
    {
      provide: CreateItemUnitsUseCase,
      useFactory: (itemRepo, itemUnitRepo, prisma: PrismaService) =>
        new CreateItemUnitsUseCase(itemRepo, itemUnitRepo, prisma),
      inject: [ITEM_REPOSITORY, ITEM_UNIT_REPOSITORY, PrismaService],
    },
    {
      provide: ListUnitsUseCase,
      useFactory: (itemRepo, itemUnitRepo) =>
        new ListUnitsUseCase(itemRepo, itemUnitRepo),
      inject: [ITEM_REPOSITORY, ITEM_UNIT_REPOSITORY],
    },
    {
      provide: GetUnitUseCase,
      useFactory: (itemUnitRepo) => new GetUnitUseCase(itemUnitRepo),
      inject: [ITEM_UNIT_REPOSITORY],
    },
    {
      provide: InstallUnitUseCase,
      useFactory: (itemUnitRepo, itemComponentRepo, prisma: PrismaService) =>
        new InstallUnitUseCase(itemUnitRepo, itemComponentRepo, prisma),
      inject: [
        ITEM_UNIT_REPOSITORY,
        ITEM_COMPONENT_REPOSITORY,
        PrismaService,
      ],
    },
    {
      provide: DetachUnitUseCase,
      useFactory: (itemUnitRepo, prisma: PrismaService) =>
        new DetachUnitUseCase(itemUnitRepo, prisma),
      inject: [ITEM_UNIT_REPOSITORY, PrismaService],
    },
    {
      provide: ScrapUnitUseCase,
      useFactory: (itemUnitRepo, prisma: PrismaService) =>
        new ScrapUnitUseCase(itemUnitRepo, prisma),
      inject: [ITEM_UNIT_REPOSITORY, PrismaService],
    },
  ],
  exports: [
    CreateItemUnitsUseCase,
    ListUnitsUseCase,
    GetUnitUseCase,
    InstallUnitUseCase,
    DetachUnitUseCase,
    ScrapUnitUseCase,
  ],
})
export class ItemUnitsModule {}
