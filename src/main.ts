import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { GlobalExceptionFilter } from './application/exception/global-exception.filter';
import { parseAllowedOrigins } from './core/common/config/cors.util';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import helmet from 'helmet';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const logger = new Logger('Main');

  // Enable global validation pipe with transformation
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
      whitelist: true,
    }),
  );

  // Security headers with comprehensive CSP configuration
  app.use(
    helmet({
      crossOriginResourcePolicy: {
        policy: 'cross-origin',
      },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          scriptSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'", 'https:'],
          objectSrc: ["'none'"],
          mediaSrc: ["'self'"],
          frameSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: [],
          workerSrc: ["'self'"],
          manifestSrc: ["'self'"],
          prefetchSrc: ["'self'"],
          navigateTo: ["'self'"],
        },
        reportOnly: false,
      },
      hsts: {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true,
      },
      noSniff: true,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      xssFilter: true,
      frameguard: { action: 'deny' },
    }),
  );

  // Serve static files from uploads directory
  app.useStaticAssets(join(__dirname, '..', 'uploads'), {
    prefix: '/uploads',
  });

  const config = new DocumentBuilder()
    .setTitle('Car auto parts warehouse management system')
    .setDescription('This is WMS REST API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);

  // CORS: parse + normalize ALLOWED_ORIGINS (see cors.util.ts) and log the
  // result so a misconfigured value is obvious at startup.
  const allowedOrigins = parseAllowedOrigins(process.env.ALLOWED_ORIGINS);
  logger.log(`CORS allowed origins: ${allowedOrigins.join(', ')}`);

  app.enableCors({
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-CSRF-Token',
      'Accept',
      'X-Requested-With',
    ],
  });

  app.useGlobalFilters(new GlobalExceptionFilter(logger));

  // Let Nest run onModuleDestroy/onApplicationShutdown on SIGTERM/SIGINT
  // (important for containers: closes the Prisma/pg pool cleanly).
  app.enableShutdownHooks();

  // Vercel runs this file as a serverless handler and sets VERCEL=1. Everywhere
  // else (Docker, VM, local) we start a real HTTP server on PORT.
  const isServerless =
    process.env.VERCEL === '1' || process.env.SERVERLESS === 'true';

  if (!isServerless) {
    const port = Number(process.env.PORT ?? 3000);
    await app.listen(port);
    logger.log(`Application is running on: http://localhost:${port}`);
  }

  return app;
}

let app;

// Serverless handler for Vercel
export default async function handler(req, res) {
  if (!app) {
    app = await bootstrap();
    await app.init();
  }
  return app.getHttpAdapter().getInstance()(req, res);
}

// For local development
if (require.main === module) {
  bootstrap();
}
