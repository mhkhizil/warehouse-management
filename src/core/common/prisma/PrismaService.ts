import {
  Global,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../../generated/prisma/client';
import { summarizeDatabaseError } from './database-error.util';

@Global()
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      adapter: new PrismaPg({
        connectionString: process.env.DATABASE_URL,
      }),
    });
  }

  async onModuleInit() {
    try {
      await this.$connect();
      // Prisma 7 + driver adapters open connections lazily, so a wrong
      // DATABASE_URL would otherwise only surface as random 500s on the first
      // query. Force one round-trip and fail at startup with a clear message.
      await this.$queryRaw`SELECT 1`;
      this.logger.log('Database connection established');
    } catch (error) {
      const summary = summarizeDatabaseError(error);
      this.logger.error(
        `Database connection failed${summary.code ? ` [${summary.code}]` : ''}: ${summary.message}` +
          ' — check DATABASE_URL and ?sslmode=require (Supabase direct hosts are IPv6-only; use the pooler)',
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
