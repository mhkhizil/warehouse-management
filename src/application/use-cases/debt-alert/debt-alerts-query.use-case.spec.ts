import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import {
  DebtAlertEntityType,
  DebtAlertSeverity,
} from '../../../generated/prisma/client';
import { DebtAlertsQueryUseCase } from './debt-alerts-query.use-case';

const buildPrisma = () => ({
  debtAlert: {
    findMany: vi.fn().mockResolvedValue([]),
    count: vi.fn().mockResolvedValue(0),
    groupBy: vi.fn().mockResolvedValue([]),
    updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    findUnique: vi.fn().mockResolvedValue(null),
  },
});

describe('DebtAlertsQueryUseCase', () => {
  let prisma: ReturnType<typeof buildPrisma>;
  let useCase: DebtAlertsQueryUseCase;

  beforeEach(() => {
    prisma = buildPrisma();
    useCase = new DebtAlertsQueryUseCase(prisma as any);
  });

  it('lists alerts with filters and pagination defaults', async () => {
    prisma.debtAlert.count.mockResolvedValue(3);

    const result = await useCase.findAll({
      entityType: DebtAlertEntityType.CUSTOMER,
      alertType: DebtAlertSeverity.OVERDUE,
      isRead: false,
    });

    expect(prisma.debtAlert.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          entityType: DebtAlertEntityType.CUSTOMER,
          alertType: DebtAlertSeverity.OVERDUE,
          isRead: false,
        },
        skip: 0,
        take: 20,
      }),
    );
    expect(result.total).toBe(3);
  });

  it('forces isRead=false for the active feed', async () => {
    await useCase.findActive({ take: 5 });

    expect(prisma.debtAlert.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isRead: false },
        take: 5,
      }),
    );
  });

  it('builds counters grouped by entity type and severity', async () => {
    prisma.debtAlert.count
      .mockResolvedValueOnce(10) // total
      .mockResolvedValueOnce(4); // unread
    prisma.debtAlert.groupBy
      .mockResolvedValueOnce([
        { entityType: DebtAlertEntityType.CUSTOMER, _count: { _all: 7 } },
        { entityType: DebtAlertEntityType.SUPPLIER, _count: { _all: 3 } },
      ])
      .mockResolvedValueOnce([
        { alertType: DebtAlertSeverity.APPROACHING, _count: { _all: 2 } },
        { alertType: DebtAlertSeverity.DUE, _count: { _all: 3 } },
        { alertType: DebtAlertSeverity.OVERDUE, _count: { _all: 5 } },
      ]);

    const counters = await useCase.getCounters();

    expect(counters).toEqual({
      total: 10,
      unread: 4,
      read: 6,
      byEntityType: { customer: 7, supplier: 3 },
      byAlertType: { approaching: 2, due: 3, overdue: 5 },
    });
  });

  it('marks a single alert read and returns the row', async () => {
    prisma.debtAlert.updateMany.mockResolvedValue({ count: 1 });
    prisma.debtAlert.findUnique.mockResolvedValue({ id: 7, isRead: true });

    const result = await useCase.markRead(7);

    expect(prisma.debtAlert.updateMany).toHaveBeenCalledWith({
      where: { id: 7, isRead: false },
      data: { isRead: true, readAt: expect.any(Date) },
    });
    expect(result).toEqual({ id: 7, isRead: true });
  });

  it('throws NotFound for an unknown alert id', async () => {
    await expect(useCase.markRead(999)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('marks all unread alerts and reports the count', async () => {
    prisma.debtAlert.updateMany.mockResolvedValue({ count: 4 });

    await expect(useCase.markAllRead()).resolves.toEqual({ updated: 4 });
    expect(prisma.debtAlert.updateMany).toHaveBeenCalledWith({
      where: { isRead: false },
      data: { isRead: true, readAt: expect.any(Date) },
    });
  });
});
