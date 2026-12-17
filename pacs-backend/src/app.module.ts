import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { BandejaModule } from './bandeja/bandeja.module';
import { validateEnv } from './config/env.validation';
import { EstudiosModule } from './estudios/estudios.module';
import { HealthController } from './health/health.controller';
import { OrthancModule } from './orthanc/orthanc.module';
import { PacientesModule } from './pacientes/pacientes.module';
import { PrismaModule } from './prisma/prisma.module';
import { ReportesModule } from './reportes/reportes.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    PrismaModule,
    AuthModule,
    OrthancModule,
    BandejaModule,
    EstudiosModule,
    PacientesModule,
    ReportesModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
