import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { APP_CONFIG, type AppConfig } from './config/app-config';
import { setupSwagger } from './swagger';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });

  const config = app.get<AppConfig>(APP_CONFIG);
  app.useLogger(app.get(Logger));

  // Behind a proxy (Docker, Render, Fly), trust one hop so `req.ip` and
  // `secure` cookies are computed from the real client, not the proxy.
  app.set('trust proxy', 1);

  app.use(
    helmet({
      // The API serves JSON and the Swagger UI, never a page that embeds
      // third-party content, so the strict defaults are fine — except CSP,
      // which would block Swagger UI's inline bootstrap script.
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use(compression());
  app.use(cookieParser());

  app.enableCors({
    origin: config.cors.origins,
    // Required for the httpOnly cookie session to work cross-origin.
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-request-id'],
    exposedHeaders: ['x-request-id'],
    maxAge: 86_400,
  });

  app.setGlobalPrefix(config.apiPrefix, {
    exclude: ['health', 'health/ready'],
  });

  // Body size: generous enough for a long markdown post, small enough that a
  // rogue client cannot exhaust memory.
  app.useBodyParser('json', { limit: '256kb' });

  app.enableShutdownHooks();

  if (config.swaggerEnabled) setupSwagger(app, config);

  await app.listen(config.port, '0.0.0.0');

  const url = `http://localhost:${config.port}`;
  const logger = app.get(Logger);
  logger.log(`DevLink API ready on ${url}/${config.apiPrefix}  ·  env=${config.env}`);
  if (config.swaggerEnabled) logger.log(`API reference on ${url}/api/docs`);
}

void bootstrap();
