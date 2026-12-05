import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  DebtAlertEntityType,
  DebtAlertSeverity,
  Prisma,
} from '../../../generated/prisma/client';
import { PrismaService } from '../../../infrastructure/persistence/prisma/prisma.service';

export type DebtAlertFilter = {
  entityType?: DebtAlertEntityType;
  alertType?: DebtAlertSeverity;
  isRead?: boolean;
  skip?: number;
  take?: number;
};

/**
 * Read side of the persisted debt-alert feed: list, counters and read state.
 * Writes happen in DebtAlertService (cron) which upserts one row per
 * entity/debt/severity.
 */
@Injectable()
export class DebtAlertsQueryUseCase {
  private readonly logger = new Logger(DebtAlertsQueryUseCase.name);

  constructor(private readonly prisma: PrismaService) {}

  async findAll(filter: DebtAlertFilter = {}) {
    return this.query(filter);
  }

  async findActive(filter: DebtAlertFilter = {}) {
    return this.query({ ...filter, isRead: false });
  }

  async getCounters() {
    const [total, unread, byEntity, byType] = await Promise.all([
      this.prisma.debtAlert.count(),
      this.prisma.debtAlert.count({ where: { isRead: false } }),
      this.prisma.debtAlert.groupBy({
        by: ['entityType'],
        _count: { _all: true },
      }),
      this.prisma.debtAlert.groupBy({
        by: ['alertType'],
        _count: { _all: true },
      }),
    ]);

    const byEntityType = { customer: 0, supplier: 0 };
    for (const row of byEntity) {
      const key =
        row.entityType === DebtAlertEntityType.CUSTOMER
          ? 'customer'
          : 'supplier';
      byEntityType[key] = row._count._all;
    }

    const byAlertType = { approaching: 0, due: 0, overdue: 0 };
    for (const row of byType) {
      byAlertType[row.alertType.toLowerCase()] = row._count._all;
    }

    return {
      total,
      unread,
      read: total - unread,
      byEntityType,
      byAlertType,
    };
  }

  async markRead(id: number) {
    const result = await this.prisma.debtAlert.updateMany({
      where: { id, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });

    if (result.count === 0) {
      const exists = await this.prisma.debtAlert.findUnique({
        where: { id },
        select: { id: true },
      });

      if (!exists) {
        throw new NotFoundException(`Debt alert with ID ${id} not found`);
      }
      // Already read: idempotent success.
    }

    return this.prisma.debtAlert.findUnique({ where: { id } });
  }

  async markAllRead() {
    const result = await this.prisma.debtAlert.updateMany({
      where: { isRead: false },
      data: { isRead: true, readAt: new Date() },
    });

    this.logger.log(`Marked ${result.count} debt alert(s) as read`);
    return { updated: result.count };
  }

  private async query(filter: DebtAlertFilter) {
    const { entityType, alertType, isRead, skip = 0, take = 20 } = filter;

    const where: Prisma.DebtAlertWhereInput = {
      ...(entityType && { entityType }),
      ...(alertType && { alertType }),
      ...(isRead !== undefined && { isRead }),
    };

    const [items, total] = await Promise.all([
      this.prisma.debtAlert.findMany({
        where,
        orderBy: [{ isRead: 'asc' }, { createdAt: 'desc' }],
        skip,
        take,
      }),
      this.prisma.debtAlert.count({ where }),
    ]);

    return { items, total };
  }
}
