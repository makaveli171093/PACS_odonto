import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { OrthancModule } from '../orthanc/orthanc.module';
import { BandejaController } from './bandeja.controller';
import { BandejaService } from './bandeja.service';

@Module({
  imports: [
    OrthancModule,
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        storage: memoryStorage(),
        limits: {
          fileSize: config.get<number>('MAX_UPLOAD_MB', 40) * 1024 * 1024,
        },
      }),
    }),
  ],
  controllers: [BandejaController],
  providers: [BandejaService],
  exports: [BandejaService],
})
export class BandejaModule {}
