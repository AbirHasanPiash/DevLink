import { Module, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { ZodValidationPipe } from 'nestjs-zod';
import { ulid } from 'ulid';
import { AuthModule } from './auth/auth.module';
import { CommentsModule } from './comments/comments.module';
import { REQUEST_ID_HEADER } from './common/constants';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { ResponseEnvelopeInterceptor } from './common/interceptors/response-envelope.interceptor';
import { NormalizeBodyMiddleware } from './common/middleware/normalize-body.middleware';
import { RequestContextMiddleware } from './common/middleware/request-context.middleware';
import { APP_CONFIG, type AppConfig, buildAppConfig } from './config/app-config';
import { AppConfigModule } from './config/config.module';
import { CountersModule } from './counters/counters.module';
import { DevelopersModule } from './developers/developers.module';
import { HealthModule } from './health/health.module';
import { PostsModule } from './posts/posts.module';
import { PrismaModule } from './prisma/prisma.module';
import { ReactionsModule } from './reactions/reactions.module';
import { TagsModule } from './tags/tags.module';

@Module({
  imports: [
    AppConfigModule,

    // Structured JSON logs in production, human-readable in development.
    // Every line carries the request id, so one request is greppable end to end.
    LoggerModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        pinoHttp: {
          level: config.logLevel,
          genReqId: (req, res) => {
            const existing = req.headers[REQUEST_ID_HEADER];
            const id = typeof existing === 'string' && existing.length <= 64 ? existing : ulid();
            res.setHeader(REQUEST_ID_HEADER, id);
            return id;
          },
          autoLogging: { ignore: (req) => req.url?.startsWith('/health') === true },
          redact: {
            paths: [
              'req.headers.authorization',
              'req.headers.cookie',
              'res.headers["set-cookie"]',
              'req.body.password',
              'req.body.refreshToken',
            ],
            remove: true,
          },
          serializers: {
            req: (req: { id: string; method: string; url: string }) => ({
              id: req.id,
              method: req.method,
              url: req.url,
            }),
          },
          transport: config.isProduction
            ? undefined
            : {
                target: 'pino-pretty',
                options: { singleLine: true, colorize: true, translateTime: 'HH:MM:ss.l' },
              },
        },
      }),
    }),

    // Two named buckets: a generous default and a strict one for auth routes.
    ThrottlerModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        throttlers: [
          { name: 'default', ttl: config.throttle.ttlMs, limit: config.throttle.limit },
          { name: 'auth', ttl: config.throttle.authTtlMs, limit: config.throttle.authLimit },
        ],
      }),
    }),

    PrismaModule,
    CountersModule,
    AuthModule,
    DevelopersModule,
    PostsModule,
    CommentsModule,
    ReactionsModule,
    TagsModule,
    HealthModule,
  ],
  providers: [
    // Order matters: the guard runs before the pipe, so unauthenticated
    // requests are rejected before we spend time validating their body.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware, NormalizeBodyMiddleware).forRoutes('*path');
  }
}

/** Used by `src/openapi.ts` and the e2e suite, which build the app without booting it. */
export const appConfigForBootstrap = (): AppConfig => buildAppConfig();
