import { Module } from '@nestjs/common';
import { RepositoriesModule } from '../../infrastructure/persistence/repositories/repositories.module';
import {
  ITEM_COMPONENT_REPOSITORY,
  ITEM_REPOSITORY,
  STOCK_MOVEMENT_REPOSITORY,
} from '../../domain/constants/repository.tokens';
import { IItemRepository } from '../../domain/interfaces/repositories/item.repository.interface';
import { IItemComponentRepository } from '../../domain/interfaces/repositories/item-component.repository.interface';
import { IStockMovementRepository } from '../../domain/interfaces/repositories/stock-movement.repository.interface';
import { PrismaService } from '../../infrastructure/persistence/prisma/prisma.service';
import { StockMovementsController } from '../controller/stock-movements.controller';
import { AssembleStockUseCase } from '../use-cases/stock-movement/assemble-stock.use-case';
import { DisassembleStockUseCase } from '../use-cases/stock-movement/disassemble-stock.use-case';
import { GetStockMovementUseCase } from '../use-cases/stock-movement/get-stock-movement.use-case';
import { ListStockMovementsUseCase } from '../use-cases/stock-movement/list-stock-movements.use-case';

@Module({
  imports: [RepositoriesModule],
  controllers: [StockMovementsController],
  providers: [
    {
      provide: AssembleStockUseCase,
      useFactory: (
        itemRepo: IItemRepository,
        itemComponentRepo: IItemComponentRepository,
        prisma: PrismaService,
      ) => {
        return new AssembleStockUseCase(itemRepo, itemComponentRepo, prisma);
      },
      inject: [ITEM_REPOSITORY, ITEM_COMPONENT_REPOSITORY, PrismaService],
    },
    {
      provide: DisassembleStockUseCase,
      useFactory: (
        itemRepo: IItemRepository,
        itemComponentRepo: IItemComponentRepository,
        prisma: PrismaService,
      ) => {
        return new DisassembleStockUseCase(itemRepo, itemComponentRepo, prisma);
      },
      inject: [ITEM_REPOSITORY, ITEM_COMPONENT_REPOSITORY, PrismaService],
    },
    {
      provide: ListStockMovementsUseCase,
      useFactory: (stockMovementRepo: IStockMovementRepository) => {
        return new ListStockMovementsUseCase(stockMovementRepo);
      },
      inject: [STOCK_MOVEMENT_REPOSITORY],
    },
    {
      provide: GetStockMovementUseCase,
      useFactory: (stockMovementRepo: IStockMovementRepository) => {
        return new GetStockMovementUseCase(stockMovementRepo);
      },
      inject: [STOCK_MOVEMENT_REPOSITORY],
    },
  ],
  exports: [
    AssembleStockUseCase,
    DisassembleStockUseCase,
    ListStockMovementsUseCase,
    GetStockMovementUseCase,
  ],
})
export class StockMovementsModule {}
