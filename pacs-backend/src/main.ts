import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { json, NextFunction, Request, Response, urlencoded } from 'express';
import { AppModule } from './app.module';
import { OrthancProxyMiddleware } from './orthanc/orthanc-proxy.middleware';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT', 3001);
  const corsOrigin = configService.get<string>('CORS_ORIGIN', '*');
  const maxUploadMb = configService.get<number>('MAX_UPLOAD_MB', 40);

  app.use(json({ limit: `${maxUploadMb}mb` }));
  app.use(urlencoded({ extended: true, limit: `${maxUploadMb}mb` }));

  app.enableCors({
    origin: corsOrigin === '*' ? true : corsOrigin.split(',').map((s) => s.trim()),
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Proxy hacia Orthanc (Stone Web Viewer + DICOMweb) en el mismo origen que la API.
  const orthancProxy = app.get(OrthancProxyMiddleware);
  app.use('/orthanc-proxy', (req: Request, res: Response, next: NextFunction) =>
    orthancProxy.use(req, res, next),
  );

  await app.listen(port, '0.0.0.0');
  logger.log(`pacs-backend escuchando en http://0.0.0.0:${port}`);
}

void bootstrap();
