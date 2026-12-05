import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

import { NotificationService } from './NotificationService';
import { PrismaService } from '../prisma/PrismaService';
import {
  DebtAlertEntityType,
  DebtAlertSeverity,
} from '../../../generated/prisma/client';

export interface DebtAlert {
  id: number;
  /** Persisted DebtAlert.id (set once the alert is written to the feed). */
  alertId?: number;
  type: 'customer' | 'supplier';
  entityId: number;
  entityName: string;
  amount: number;
  dueDate: Date;
  daysUntilDue: number;
  isOverdue: boolean;
  alertType: 'approaching' | 'due' | 'overdue';
}

@Injectable()
export class DebtAlertService {
  private readonly logger = new Logger(DebtAlertService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
  ) {}

  /**
   * Check for debt alerts every 10 minutes
   */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async checkDebtAlerts() {
    this.logger.log('Checking for debt alerts...');

    try {
      await Promise.all([
        this.checkCustomerDebtAlerts(),
        this.checkSupplierDebtAlerts(),
      ]);
    } catch (error) {
      this.logger.error('Error checking debt alerts:', error);
    }
  }

  /**
   * Check for overdue debts daily at 9 AM
   */
  @Cron('0 9 * * *')
  async checkOverdueDebts() {
    this.logger.log('Checking for overdue debts...');

    try {
      await Promise.all([
        this.checkCustomerOverdueDebts(),
        this.checkSupplierOverdueDebts(),
      ]);
    } catch (error) {
      this.logger.error('Error checking overdue debts:', error);
    }
  }

  /**
   * Upserts an alert into the persisted feed (one row per entity/debt/severity)
   * so the REST API can list alerts, count them and track read state. Pusher is
   * still the live channel. Any storage failure must not stop the push, hence
   * the try/catch returning null.
   */
  private async persistAlert(alert: DebtAlert) {
    const entityType =
      alert.type === 'customer'
        ? DebtAlertEntityType.CUSTOMER
        : DebtAlertEntityType.SUPPLIER;

    const alertType = {
      approaching: DebtAlertSeverity.APPROACHING,
      due: DebtAlertSeverity.DUE,
      overdue: DebtAlertSeverity.OVERDUE,
    }[alert.alertType];

    try {
      return await this.prisma.debtAlert.upsert({
        where: {
          entityType_debtId_alertType: {
            entityType,
            debtId: alert.id,
            alertType,
          },
        },
        update: {
          entityId: alert.entityId,
          entityName: alert.entityName,
          amount: alert.amount,
          dueDate: alert.dueDate,
        },
        create: {
          entityType,
          entityId: alert.entityId,
          debtId: alert.id,
          alertType,
          entityName: alert.entityName,
          amount: alert.amount,
          dueDate: alert.dueDate,
        },
      });
    } catch (error) {
      this.logger.error(
        `Failed to persist ${alert.type} ${alert.alertType} alert for debt ${alert.id}: ${(error as Error).message}`,
      );
      return null;
    }
  }

  private async checkCustomerDebtAlerts() {
    const now = new Date();
    const threeDaysFromNow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const oneDayFromNow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    // Get customer debts that are due soon or overdue
    const customerDebts = await this.prisma.debt.findMany({
      where: {
        isSettled: false,
        dueDate: {
          lte: threeDaysFromNow,
        },
        // Scan while any one-time flag is still open (alertSent covers overdue).
        // OR: [{ approachingAlertSent: false }, { dueAlertSent: false }],
        OR: [
          { approachingAlertSent: false },
          { dueAlertSent: false },
          { alertSent: false },
        ],
      },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
      },
    });

    for (const debt of customerDebts) {
      const daysUntilDue = Math.ceil(
        (debt.dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
      );
      const isOverdue = debt.dueDate < now;

      let alertType: 'approaching' | 'due' | 'overdue';
      if (isOverdue) {
        alertType = 'overdue';
      } else if (debt.dueDate <= oneDayFromNow) {
        alertType = 'due';
      } else {
        alertType = 'approaching';
      }

      const customerRel = (debt as any).customer;
      const alert: DebtAlert = {
        id: debt.id,
        type: 'customer',
        entityId: customerRel.id,
        entityName: customerRel.name,
        amount: debt.amount,
        dueDate: debt.dueDate,
        daysUntilDue,
        isOverdue,
        alertType,
      };

      // Only send the alert if it hasn't been sent for this type yet
      const approachingSent = (debt as any).approachingAlertSent as boolean;
      const dueSent = (debt as any).dueAlertSent as boolean;

      // Persist every classification so the REST feed has rows to serve.
      const storedAlert = await this.persistAlert(alert);

      if (alertType === 'approaching' && !approachingSent) {
        await this.sendDebtAlert({ ...alert, alertId: storedAlert?.id });
        await this.markSpecificAlertAsSent(debt.id, 'customer', 'approaching');
      } else if (alertType === 'due' && !dueSent) {
        await this.sendDebtAlert({ ...alert, alertId: storedAlert?.id });
        await this.markSpecificAlertAsSent(debt.id, 'customer', 'due');
      }
      // overdue rows are persisted for the feed; the daily job owns reminders
    }
  }

  private async checkSupplierDebtAlerts() {
    const now = new Date();
    const threeDaysFromNow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const oneDayFromNow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    // Get supplier debts that are due soon or overdue
    const supplierDebts = await this.prisma.supplierDebt.findMany({
      where: {
        isSettled: false,
        dueDate: {
          lte: threeDaysFromNow,
        },
        OR: [
          { approachingAlertSent: false },
          { dueAlertSent: false },
          { alertSent: false },
        ],
      },
      include: {
        supplier: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
      },
    });

    for (const debt of supplierDebts) {
      const daysUntilDue = Math.ceil(
        (debt.dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
      );
      const isOverdue = debt.dueDate < now;

      let alertType: 'approaching' | 'due' | 'overdue';
      if (isOverdue) {
        alertType = 'overdue';
      } else if (debt.dueDate <= oneDayFromNow) {
        alertType = 'due';
      } else {
        alertType = 'approaching';
      }

      const supplierRel = (debt as any).supplier;
      const alert: DebtAlert = {
        id: debt.id,
        type: 'supplier',
        entityId: supplierRel.id,
        entityName: supplierRel.name,
        amount: debt.amount,
        dueDate: debt.dueDate,
        daysUntilDue,
        isOverdue,
        alertType,
      };

      const sApproachingSent = (debt as any).approachingAlertSent as boolean;
      const sDueSent = (debt as any).dueAlertSent as boolean;

      const storedAlert = await this.persistAlert(alert);

      if (alertType === 'approaching' && !sApproachingSent) {
        await this.sendDebtAlert({ ...alert, alertId: storedAlert?.id });
        await this.markSpecificAlertAsSent(debt.id, 'supplier', 'approaching');
      } else if (alertType === 'due' && !sDueSent) {
        await this.sendDebtAlert({ ...alert, alertId: storedAlert?.id });
        await this.markSpecificAlertAsSent(debt.id, 'supplier', 'due');
      }
      // overdue rows are persisted for the feed; reminders are handled elsewhere
    }
  }

  private async checkCustomerOverdueDebts() {
    const now = new Date();

    // Get customer debts that are overdue
    const overdueCustomerDebts = await this.prisma.debt.findMany({
      where: {
        isSettled: false,
        dueDate: {
          lt: now,
        },
      },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
      },
    });

    for (const debt of overdueCustomerDebts) {
      const daysOverdue = Math.ceil(
        (now.getTime() - debt.dueDate.getTime()) / (1000 * 60 * 60 * 24),
      );

      const alert: DebtAlert = {
        id: debt.id,
        type: 'customer',
        entityId: debt.customer.id,
        entityName: debt.customer.name,
        amount: debt.amount,
        dueDate: debt.dueDate,
        daysUntilDue: -daysOverdue,
        isOverdue: true,
        alertType: 'overdue',
      };

      await this.sendDebtAlert(alert);
    }
  }

  private async checkSupplierOverdueDebts() {
    const now = new Date();

    // Get supplier debts that are overdue
    const overdueSupplierDebts = await this.prisma.supplierDebt.findMany({
      where: {
        isSettled: false,
        dueDate: {
          lt: now,
        },
      },
      include: {
        supplier: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
      },
    });

    for (const debt of overdueSupplierDebts) {
      const daysOverdue = Math.ceil(
        (now.getTime() - debt.dueDate.getTime()) / (1000 * 60 * 60 * 24),
      );

      const alert: DebtAlert = {
        id: debt.id,
        type: 'supplier',
        entityId: debt.supplier.id,
        entityName: debt.supplier.name,
        amount: debt.amount,
        dueDate: debt.dueDate,
        daysUntilDue: -daysOverdue,
        isOverdue: true,
        alertType: 'overdue',
      };

      await this.sendDebtAlert(alert);
    }
  }

  private async sendDebtAlert(alert: DebtAlert) {
    try {
      const channelName = 'debt-alerts';
      const eventName = 'debt-alert';

      await this.notificationService.pusher.trigger(channelName, eventName, {
        ...alert,
        dueDate: alert.dueDate.toISOString(),
        timestamp: new Date().toISOString(),
      });

      this.logger.log(
        `Debt alert sent for ${alert.type} ${alert.entityName}: ${alert.alertType}`,
      );
    } catch (error) {
      this.logger.error('Error sending debt alert:', error);
    }
  }

  private async markAlertAsSent(debtId: number, type: 'customer' | 'supplier') {
    try {
      if (type === 'customer') {
        await this.prisma.debt.update({
          where: { id: debtId },
          data: { alertSent: true },
        });
      } else {
        await this.prisma.supplierDebt.update({
          where: { id: debtId },
          data: { alertSent: true },
        });
      }
    } catch (error) {
      this.logger.error(`Error marking ${type} debt alert as sent:`, error);
    }
  }

  private async markSpecificAlertAsSent(
    debtId: number,
    type: 'customer' | 'supplier',
    alertType: 'approaching' | 'due',
  ) {
    try {
      const updateData =
        alertType === 'approaching'
          ? { approachingAlertSent: true }
          : { dueAlertSent: true, alertSent: true };
      if (type === 'customer') {
        await this.prisma.debt.update({
          where: { id: debtId },
          data: updateData as any,
        });
      } else {
        await this.prisma.supplierDebt.update({
          where: { id: debtId },
          data: updateData as any,
        });
      }
    } catch (error) {
      this.logger.error(
        `Error marking ${type} ${alertType} alert as sent:`,
        error,
      );
    }
  }

  /**
   * Manually trigger debt alerts for testing
   */
  async triggerDebtAlerts() {
    this.logger.log('Manually triggering debt alerts...');
    // Admin trigger runs every bucket (approaching/due scan + the overdue job)
    // so all notification types can be exercised from one call.
    await Promise.all([this.checkDebtAlerts(), this.checkOverdueDebts()]);
  }

  /**
   * Reset alert flags for testing
   */
  async resetAlertFlags() {
    await Promise.all([
      this.prisma.debt.updateMany({
        where: {},
        data: {
          alertSent: false,
          approachingAlertSent: false,
          dueAlertSent: false,
        } as any,
      }),
      this.prisma.supplierDebt.updateMany({
        where: {},
        data: {
          alertSent: false,
          approachingAlertSent: false,
          dueAlertSent: false,
        } as any,
      }),
      // Drop the persisted feed as well so a fresh trigger regenerates it.
      this.prisma.debtAlert.deleteMany({}),
    ]);
    this.logger.log('Alert flags reset successfully');
  }
}
