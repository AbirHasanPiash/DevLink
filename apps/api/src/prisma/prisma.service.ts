import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { APP_CONFIG, type AppConfig } from '../config/app-config';
import { Prisma, PrismaClient } from '../generated/prisma/client';

/**
 * Prisma 7 talks to PostgreSQL through a driver adapter (`pg`) instead of a
 * bundled Rust engine, so the connection pool is configured here rather than in
 * the connection string.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    const adapter = new PrismaPg({
      connectionString: config.database.url,
      max: config.database.poolMax,
      // Fail fast instead of hanging a request for a minute when the database
      // is unreachable.
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 30_000,
    });

    super({
      adapter,
      log: config.isProduction
        ? [
            { emit: 'event', level: 'warn' },
            { emit: 'event', level: 'error' },
          ]
        : [
            { emit: 'event', level: 'query' },
            { emit: 'event', level: 'warn' },
            { emit: 'event', level: 'error' },
          ],
    });
  }

  async onModuleInit(): Promise<void> {
    if (!(process.env.NODE_ENV === 'production')) {
      // Slow-query visibility in development, without a logging dependency.
      this.$on('query' as never, (event: Prisma.QueryEvent) => {
        if (event.duration >= 150) {
          this.logger.warn(`Slow query (${event.duration}ms): ${event.query}`);
        }
      });
    }
    this.$on('error' as never, (event: Prisma.LogEvent) => this.logger.error(event.message));
    this.$on('warn' as never, (event: Prisma.LogEvent) => this.logger.warn(event.message));

    await this.$connect();
    this.logger.log('Connected to PostgreSQL');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /**
   * Deletes every row, in FK-safe order. Used only by the e2e suite; guarded so
   * it can never run against a non-test database by accident.
   */
  async truncateAll(): Promise<void> {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('truncateAll() is not available in production');
    }
    await this.$executeRaw`TRUNCATE TABLE
      "reactions", "post_tags", "comments", "posts", "tags",
      "skills", "experiences", "refresh_tokens", "users"
      RESTART IDENTITY CASCADE`;
  }
}

/** Anything that can run a query: the client itself or an interactive transaction. */
export type PrismaTransaction = Omit<
  PrismaClient,
  '$connect' | '$disconnect' | '$on' | '$transaction' | '$extends'
>;
