import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../../generated/prisma/client';
import { exec } from 'child_process';
import { promisify } from 'util';
import { summarizeDatabaseError } from '../../../core/common/prisma/database-error.util';

const execAsync = promisify(exec);

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    super({
      adapter: new PrismaPg({
        connectionString: process.env.DATABASE_URL,
      }),
      log:
        process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
    });
  }

  async onModuleInit() {
    try {
      await this.$connect();
      // Force a real round-trip so a bad connection string fails at boot
      // instead of surfacing as random 500s on the first query.
      await this.$queryRaw`SELECT 1`;
    } catch (error) {
      const summary = summarizeDatabaseError(error);
       
      console.error(
        `Database connection failed${summary.code ? ` [${summary.code}]` : ''}: ${summary.message}`,
      );
      throw error;
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Helper method for cleaning up database during testing
   */
  async cleanDatabase() {
    if (process.env.NODE_ENV !== 'production') {
      // Add model cleanup as needed for testing
      const models = Reflect.ownKeys(this).filter(
        (key) =>
          key[0] !== '_' &&
          key[0] !== '$' &&
          typeof this[key] === 'object' &&
          this[key] !== null,
      );

      await Promise.all(models.map((modelKey) => this[modelKey].deleteMany()));

      // Run seed after cleaning
      try {
        await execAsync('npm run db:seed');
        console.log('Database seeded successfully');
      } catch (error) {
        console.error('Error seeding database:', error);
      }
    }
  }
}
