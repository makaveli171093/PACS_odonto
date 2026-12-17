import { Controller, Get } from '@nestjs/common';
import { OrthancService } from '../orthanc/orthanc.service';
import { PrismaService } from '../prisma/prisma.service';

@Controller('api/health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orthanc: OrthancService,
  ) {}

  @Get()
  async check() {
    let dbOk = false;
    let orthancOk = false;
    let orthancVersion: string | null = null;
    let orthancError: string | null = null;

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }

    try {
      const system = await this.orthanc.getSystem();
      orthancOk = true;
      orthancVersion = system.Version ?? null;
    } catch (error) {
      orthancOk = false;
      orthancError = error instanceof Error ? error.message : String(error);
    }

    return {
      status: dbOk && orthancOk ? 'ok' : 'degraded',
      database: dbOk ? 'ok' : 'error',
      orthanc: {
        status: orthancOk ? 'ok' : 'error',
        url: this.orthanc.getBaseUrl(),
        version: orthancVersion,
        error: orthancError,
      },
    };
  }
}
