import { Global, Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule } from '@nestjs/config';
import { APP_CONFIG, buildAppConfig } from './app-config';

/**
 * Loads `.env` (development convenience only — real deployments inject real
 * environment variables) and exposes the validated {@link AppConfig} object.
 */
@Global()
@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      // `.env.local` wins over `.env`, matching the Next.js convention used by
      // the web app so both halves of the monorepo behave the same way.
      envFilePath: ['.env.local', '.env'],
      expandVariables: true,
    }),
  ],
  providers: [{ provide: APP_CONFIG, useFactory: () => buildAppConfig() }],
  exports: [APP_CONFIG],
})
export class AppConfigModule {}
