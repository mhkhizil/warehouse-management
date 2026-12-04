import { Module } from '@nestjs/common';
import { ItemsController } from '../controller/items.controller';
import { CreateItemUseCase } from '../use-cases/item/create-item.use-case';
import { DeleteItemUseCase } from '../use-cases/item/delete-item.use-case';
import { GetItemUseCase } from '../use-cases/item/get-item.use-case';
import { ListItemsUseCase } from '../use-cases/item/list-items.use-case';
import { UpdateItemUseCase } from '../use-cases/item/update-item.use-case';
import { AddItemComponentUseCase } from '../use-cases/item-component/add-item-component.use-case';
import { ListItemComponentsUseCase } from '../use-cases/item-component/list-item-components.use-case';
import { RemoveItemComponentUseCase } from '../use-cases/item-component/remove-item-component.use-case';
import { GetItemAvailabilityUseCase } from '../use-cases/item-component/get-item-availability.use-case';
import { RepositoriesModule } from '../../infrastructure/persistence/repositories/repositories.module';
import {
  ITEM_REPOSITORY,
  STOCK_REPOSITORY,
  ITEM_COMPONENT_REPOSITORY,
  ITEM_UNIT_REPOSITORY,
} from '../../domain/constants/repository.tokens';
import { ItemRepository } from '../../infrastructure/persistence/repositories/item.repository';
import { StockRepository } from '../../infrastructure/persistence/repositories/stock.repository';

@Module({
  imports: [RepositoriesModule],
  controllers: [ItemsController],
  providers: [
    {
      provide: CreateItemUseCase,
      useFactory: (itemRepo, stockRepo) => {
        return new CreateItemUseCase(itemRepo, stockRepo);
      },
      inject: [ITEM_REPOSITORY, STOCK_REPOSITORY],
    },
    {
      provide: DeleteItemUseCase,
      useFactory: (itemRepo) => {
        return new DeleteItemUseCase(itemRepo);
      },
      inject: [ITEM_REPOSITORY],
    },
    {
      provide: GetItemUseCase,
      useFactory: (itemRepo) => {
        return new GetItemUseCase(itemRepo);
      },
      inject: [ITEM_REPOSITORY],
    },
    {
      provide: ListItemsUseCase,
      useFactory: (itemRepo) => {
        return new ListItemsUseCase(itemRepo);
      },
      inject: [ITEM_REPOSITORY],
    },
    {
      provide: UpdateItemUseCase,
      useFactory: (itemRepo, stockRepo, itemUnitRepo) => {
        return new UpdateItemUseCase(itemRepo, stockRepo, itemUnitRepo);
      },
      inject: [ITEM_REPOSITORY, STOCK_REPOSITORY, ITEM_UNIT_REPOSITORY],
    },
    {
      provide: AddItemComponentUseCase,
      useFactory: (itemRepo, itemComponentRepo) => {
        return new AddItemComponentUseCase(itemRepo, itemComponentRepo);
      },
      inject: [ITEM_REPOSITORY, ITEM_COMPONENT_REPOSITORY],
    },
    {
      provide: ListItemComponentsUseCase,
      useFactory: (itemRepo, itemComponentRepo, stockRepo) => {
        return new ListItemComponentsUseCase(
          itemRepo,
          itemComponentRepo,
          stockRepo,
        );
      },
      inject: [ITEM_REPOSITORY, ITEM_COMPONENT_REPOSITORY, STOCK_REPOSITORY],
    },
    {
      provide: RemoveItemComponentUseCase,
      useFactory: (itemRepo, itemComponentRepo) => {
        return new RemoveItemComponentUseCase(itemRepo, itemComponentRepo);
      },
      inject: [ITEM_REPOSITORY, ITEM_COMPONENT_REPOSITORY],
    },
    {
      provide: GetItemAvailabilityUseCase,
      useFactory: (itemRepo, itemComponentRepo, stockRepo, itemUnitRepo) => {
        return new GetItemAvailabilityUseCase(
          itemRepo,
          itemComponentRepo,
          stockRepo,
          itemUnitRepo,
        );
      },
      inject: [
        ITEM_REPOSITORY,
        ITEM_COMPONENT_REPOSITORY,
        STOCK_REPOSITORY,
        ITEM_UNIT_REPOSITORY,
      ],
    },
    {
      provide: ITEM_REPOSITORY,
      useClass: ItemRepository,
    },
    {
      provide: STOCK_REPOSITORY,
      useClass: StockRepository,
    },
  ],
  exports: [
    CreateItemUseCase,
    DeleteItemUseCase,
    GetItemUseCase,
    ListItemsUseCase,
    UpdateItemUseCase,
    AddItemComponentUseCase,
    ListItemComponentsUseCase,
    RemoveItemComponentUseCase,
    GetItemAvailabilityUseCase,
  ],
})
export class ItemsModule {}
