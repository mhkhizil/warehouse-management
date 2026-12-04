import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { UserRepository } from './user.repository';
import { StaffRepository } from './staff.repository';
import { ItemRepository } from './item.repository';
import { StockRepository } from './stock.repository';
import { CustomerRepository } from './customer.repository';
import { TransactionRepository } from './transaction.repository';
import { TransactionItemRepository } from './transaction-item.repository';
import { DebtRepository } from './debt.repository';
// import { ReportRepository } from './report.repository';
import { SupplierRepository } from './supplier.repository';
import { SupplierDebtRepository } from './supplier-debt.repository';
import { ItemComponentRepository } from './item-component.repository';
import { StockMovementRepository } from './stock-movement.repository';
import { ItemUnitRepository } from './item-unit.repository';
import {
  USER_REPOSITORY,
  STAFF_REPOSITORY,
  ITEM_REPOSITORY,
  STOCK_REPOSITORY,
  CUSTOMER_REPOSITORY,
  TRANSACTION_REPOSITORY,
  TRANSACTION_ITEM_REPOSITORY,
  DEBT_REPOSITORY,
  REPORT_REPOSITORY,
  SUPPLIER_REPOSITORY,
  SUPPLIER_DEBT_REPOSITORY,
  ITEM_COMPONENT_REPOSITORY,
  STOCK_MOVEMENT_REPOSITORY,
  ITEM_UNIT_REPOSITORY,
} from '../../../domain/constants/repository.tokens';

const repositories = [
  { provide: USER_REPOSITORY, useClass: UserRepository },
  { provide: STAFF_REPOSITORY, useClass: StaffRepository },
  { provide: ITEM_REPOSITORY, useClass: ItemRepository },
  { provide: STOCK_REPOSITORY, useClass: StockRepository },
  { provide: CUSTOMER_REPOSITORY, useClass: CustomerRepository },
  { provide: TRANSACTION_REPOSITORY, useClass: TransactionRepository },
  { provide: TRANSACTION_ITEM_REPOSITORY, useClass: TransactionItemRepository },
  { provide: DEBT_REPOSITORY, useClass: DebtRepository },
  // { provide: REPORT_REPOSITORY, useClass: ReportRepository },
  { provide: SUPPLIER_REPOSITORY, useClass: SupplierRepository },
  { provide: SUPPLIER_DEBT_REPOSITORY, useClass: SupplierDebtRepository },
  { provide: ITEM_COMPONENT_REPOSITORY, useClass: ItemComponentRepository },
  { provide: STOCK_MOVEMENT_REPOSITORY, useClass: StockMovementRepository },
  { provide: ITEM_UNIT_REPOSITORY, useClass: ItemUnitRepository },
];

@Module({
  imports: [PrismaModule],
  providers: [...repositories],
  exports: [...repositories],
})
export class RepositoriesModule {}
