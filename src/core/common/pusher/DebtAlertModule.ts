import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { DebtAlertService } from './DebtAlertService';
import { NotificationService } from './NotificationService';

import { DebtAlertsController } from '@src/application/controller/debt-alerts.controller';
import { DebtAlertsQueryUseCase } from '@src/application/use-cases/debt-alert/debt-alerts-query.use-case';
import { PrismaModule } from '@src/application/module/prisma.module';

@Module({
  imports: [ScheduleModule.forRoot(), PrismaModule],
  controllers: [DebtAlertsController],
  providers: [DebtAlertService, NotificationService, DebtAlertsQueryUseCase],
  exports: [DebtAlertService, NotificationService],
})
export class DebtAlertModule {}
