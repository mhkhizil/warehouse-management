import {
  BadRequestException,
  Controller,
  Post,
  Get,
  Put,
  Param,
  ParseIntPipe,
  Query,
  UseGuards,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { JwtGuard } from '../auth/guard/jwt.guard';
import { AdminGuard } from '../auth/guard/admin.guard';
import { DebtAlertService } from '../../core/common/pusher/DebtAlertService';
import { DebtAlertsQueryUseCase } from '../use-cases/debt-alert/debt-alerts-query.use-case';
import { CoreApiResonseSchema } from '../../core/common/schema/ApiResponseSchema';
import {
  DebtAlertEntityType,
  DebtAlertSeverity,
} from '../../generated/prisma/client';

const ENTITY_TYPES: Record<string, DebtAlertEntityType> = {
  customer: DebtAlertEntityType.CUSTOMER,
  supplier: DebtAlertEntityType.SUPPLIER,
};

const ALERT_TYPES: Record<string, DebtAlertSeverity> = {
  approaching: DebtAlertSeverity.APPROACHING,
  due: DebtAlertSeverity.DUE,
  overdue: DebtAlertSeverity.OVERDUE,
};

function parseEntityType(value?: string): DebtAlertEntityType | undefined {
  if (!value) return undefined;
  const parsed = ENTITY_TYPES[value.toLowerCase()];
  if (!parsed) {
    throw new BadRequestException(
      `Unknown entity type "${value}". Use customer or supplier.`,
    );
  }
  return parsed;
}

function parseAlertType(value?: string): DebtAlertSeverity | undefined {
  if (!value) return undefined;
  const parsed = ALERT_TYPES[value.toLowerCase()];
  if (!parsed) {
    throw new BadRequestException(
      `Unknown alert type "${value}". Use approaching, due or overdue.`,
    );
  }
  return parsed;
}

function parseBoolean(value?: string): boolean | undefined {
  if (value === undefined || value === '') return undefined;
  return value === 'true';
}

function parseNumber(value?: string): number | undefined {
  if (value === undefined || value === '') return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new BadRequestException(`Invalid numeric query value "${value}"`);
  }
  return parsed;
}

@ApiTags('debt-alerts')
@Controller('debt-alerts')
@UseGuards(JwtGuard)
@ApiBearerAuth()
export class DebtAlertsController {
  constructor(
    private readonly debtAlertService: DebtAlertService,
    private readonly debtAlertsQuery: DebtAlertsQueryUseCase,
  ) {}

  @Post('trigger')
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: 'Manually trigger debt alerts (Admin only)' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Debt alerts triggered successfully',
    schema: {
      properties: {
        success: { type: 'boolean', example: true },
        data: { type: 'string', example: 'Debt alerts triggered successfully' },
        message: {
          type: 'string',
          example: 'Debt alerts triggered successfully',
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'User not authenticated',
  })
  @ApiResponse({
    status: HttpStatus.FORBIDDEN,
    description: 'User not authorized to trigger alerts',
  })
  async triggerDebtAlerts() {
    await this.debtAlertService.triggerDebtAlerts();
    return CoreApiResonseSchema.success(
      'Debt alerts triggered successfully',
      'Debt alerts triggered successfully',
    );
  }

  @Post('reset-flags')
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: 'Reset alert flags for testing (Admin only)' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Alert flags reset successfully',
    schema: {
      properties: {
        success: { type: 'boolean', example: true },
        data: { type: 'string', example: 'Alert flags reset successfully' },
        message: { type: 'string', example: 'Alert flags reset successfully' },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'User not authenticated',
  })
  @ApiResponse({
    status: HttpStatus.FORBIDDEN,
    description: 'User not authorized to reset flags',
  })
  async resetAlertFlags() {
    await this.debtAlertService.resetAlertFlags();
    return CoreApiResonseSchema.success(
      'Alert flags reset successfully',
      'Alert flags reset successfully',
    );
  }

  @Get('status')
  @ApiOperation({ summary: 'Get debt alert system status' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Debt alert system status retrieved successfully',
    schema: {
      properties: {
        success: { type: 'boolean', example: true },
        data: {
          type: 'object',
          properties: {
            systemActive: { type: 'boolean', example: true },
            lastCheck: { type: 'string', example: '2025-01-30T10:00:00.000Z' },
            nextCheck: { type: 'string', example: '2025-01-30T11:00:00.000Z' },
            pusherConfigured: { type: 'boolean', example: true },
          },
        },
        message: {
          type: 'string',
          example: 'Debt alert system status retrieved successfully',
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'User not authenticated',
  })
  async getAlertSystemStatus() {
    const now = new Date();
    const nextCheck = new Date(now.getTime() + 10 * 60 * 1000); // every 10 min
    const counters = await this.debtAlertsQuery.getCounters();

    const status = {
      systemActive: true,
      lastCheck: now.toISOString(),
      nextCheck: nextCheck.toISOString(),
      pusherConfigured: !!process.env.PUSHER_APP_ID,
      totalAlerts: counters.total,
      unreadAlerts: counters.unread,
    };

    return CoreApiResonseSchema.success(
      status,
      'Debt alert system status retrieved successfully',
    );
  }

  @Get('all')
  @ApiOperation({ summary: 'List persisted debt alerts' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Alerts retrieved' })
  async getAllAlerts(
    @Query('entityType') entityType?: string,
    @Query('alertType') alertType?: string,
    @Query('isRead') isRead?: string,
    @Query('skip') skip?: string,
    @Query('take') take?: string,
  ) {
    const result = await this.debtAlertsQuery.findAll({
      entityType: parseEntityType(entityType),
      alertType: parseAlertType(alertType),
      isRead: parseBoolean(isRead),
      skip: parseNumber(skip),
      take: parseNumber(take),
    });

    return CoreApiResonseSchema.success(
      result,
      'Debt alerts retrieved successfully',
    );
  }

  @Get('active')
  @ApiOperation({ summary: 'List unread (active) debt alerts' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Active alerts retrieved' })
  async getActiveAlerts(
    @Query('entityType') entityType?: string,
    @Query('alertType') alertType?: string,
    @Query('skip') skip?: string,
    @Query('take') take?: string,
  ) {
    const result = await this.debtAlertsQuery.findActive({
      entityType: parseEntityType(entityType),
      alertType: parseAlertType(alertType),
      skip: parseNumber(skip),
      take: parseNumber(take),
    });

    return CoreApiResonseSchema.success(
      result,
      'Active debt alerts retrieved successfully',
    );
  }

  @Get('counters')
  @ApiOperation({
    summary: 'Get debt alert counters (total, unread, by entity/severity)',
  })
  @ApiResponse({ status: HttpStatus.OK, description: 'Counters retrieved' })
  async getAlertCounters() {
    return CoreApiResonseSchema.success(
      await this.debtAlertsQuery.getCounters(),
      'Debt alert counters retrieved successfully',
    );
  }

  @Get('type/:type')
  @ApiOperation({ summary: 'List alerts for a customer/supplier entity type' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Alerts retrieved' })
  async getAlertsByEntityType(
    @Param('type') type: string,
    @Query('isRead') isRead?: string,
  ) {
    const result = await this.debtAlertsQuery.findAll({
      entityType: parseEntityType(type),
      isRead: parseBoolean(isRead),
    });

    return CoreApiResonseSchema.success(
      result,
      `Debt alerts of type "${type}" retrieved successfully`,
    );
  }

  @Get('alert-type/:type')
  @ApiOperation({ summary: 'List alerts by severity (approaching/due/overdue)' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Alerts retrieved' })
  async getAlertsBySeverity(
    @Param('type') type: string,
    @Query('isRead') isRead?: string,
  ) {
    const result = await this.debtAlertsQuery.findAll({
      alertType: parseAlertType(type),
      isRead: parseBoolean(isRead),
    });

    return CoreApiResonseSchema.success(
      result,
      `Debt alerts of severity "${type}" retrieved successfully`,
    );
  }

  @Put(':id/mark-read')
  @ApiOperation({ summary: 'Mark one debt alert as read' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Alert marked as read' })
  async markAlertRead(@Param('id', ParseIntPipe) id: number) {
    return CoreApiResonseSchema.success(
      await this.debtAlertsQuery.markRead(id),
      'Debt alert marked as read',
    );
  }

  @Put('mark-all-read')
  @ApiOperation({ summary: 'Mark every unread debt alert as read' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Alerts marked as read' })
  async markAllAlertsRead() {
    return CoreApiResonseSchema.success(
      await this.debtAlertsQuery.markAllRead(),
      'All debt alerts marked as read',
    );
  }
}
