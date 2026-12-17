import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PacientesService {
  constructor(private readonly prisma: PrismaService) {}

  async search(q?: string) {
    const term = q?.trim();
    const patients = await this.prisma.patient.findMany({
      where: term
        ? {
            OR: [
              { matricula: { contains: term, mode: 'insensitive' } },
              { nombreCompleto: { contains: term, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: { updatedAt: 'desc' },
      take: 15,
    });

    return patients.map((p) => ({
      id: p.id,
      matricula: p.matricula,
      apellidoPaterno: p.apellidoPaterno,
      apellidoMaterno: p.apellidoMaterno,
      nombres: p.nombres,
      nombreCompleto: p.nombreCompleto,
      fechaNacimiento: p.fechaNacimiento ? p.fechaNacimiento.toISOString().slice(0, 10) : null,
      sexo: p.sexo,
      isHistoricalTemp: p.isHistoricalTemp,
    }));
  }
}
