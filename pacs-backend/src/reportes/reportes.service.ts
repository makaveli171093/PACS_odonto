import { Injectable } from '@nestjs/common';
import { Prisma, StudyStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { QueryReportesDto } from './dto/query-reportes.dto';

@Injectable()
export class ReportesService {
  constructor(private readonly prisma: PrismaService) {}

  async generateReport(query: QueryReportesDto) {
    const where: Prisma.StudyWhereInput = {};

    if (query.desde || query.hasta) {
      where.studyDate = {
        ...(query.desde ? { gte: query.desde.replace(/-/g, '') } : {}),
        ...(query.hasta ? { lte: query.hasta.replace(/-/g, '') } : {}),
      };
    }

    if (query.technicianId) {
      where.technicianId = query.technicianId;
    }

    if (query.medico?.trim()) {
      where.medicoRemitente = {
        contains: query.medico.trim(),
        mode: 'insensitive',
      };
    }

    if (query.estado) {
      where.estado = query.estado;
    }

    const studies = await this.prisma.study.findMany({
      where,
      include: { patient: true },
      orderBy: [{ studyDate: 'desc' }, { studyTime: 'desc' }, { createdAt: 'desc' }],
    });

    let totalPlacas = 0;
    let estudiosAsignados = 0;
    let estudiosHistoricos = 0;

    const byTechMap = new Map<
      string,
      { technicianId: string | null; tecnicoNombre: string; estudiosCount: number; placasCount: number }
    >();
    const byDoctorMap = new Map<
      string,
      { medicoRemitente: string; estudiosCount: number; placasCount: number }
    >();

    for (const s of studies) {
      totalPlacas += s.instanceCount;
      if (s.estado === StudyStatus.HISTORICO) {
        estudiosHistoricos++;
      } else {
        estudiosAsignados++;
      }

      const techKey = s.technicianId ?? '__SIN_TECNICO__';
      const techName = s.tecnicoNombre ?? 'Sin técnico (Histórico)';
      const techBucket = byTechMap.get(techKey) ?? {
        technicianId: s.technicianId,
        tecnicoNombre: techName,
        estudiosCount: 0,
        placasCount: 0,
      };
      techBucket.estudiosCount += 1;
      techBucket.placasCount += s.instanceCount;
      byTechMap.set(techKey, techBucket);

      const docKey = s.medicoRemitente;
      const docBucket = byDoctorMap.get(docKey) ?? {
        medicoRemitente: s.medicoRemitente,
        estudiosCount: 0,
        placasCount: 0,
      };
      docBucket.estudiosCount += 1;
      docBucket.placasCount += s.instanceCount;
      byDoctorMap.set(docKey, docBucket);
    }

    return {
      resumen: {
        totalEstudios: studies.length,
        totalPlacas,
        estudiosAsignados,
        estudiosHistoricos,
      },
      porTecnico: Array.from(byTechMap.values()).sort(
        (a, b) => b.estudiosCount - a.estudiosCount,
      ),
      porMedico: Array.from(byDoctorMap.values()).sort(
        (a, b) => b.estudiosCount - a.estudiosCount,
      ),
      detalle: studies.map((s) => ({
        id: s.id,
        studyDate: s.studyDate,
        studyTime: s.studyTime,
        createdAt: s.createdAt.toISOString(),
        patientName: s.patient.nombreCompleto,
        matricula: s.patient.matricula,
        medicoRemitente: s.medicoRemitente,
        tecnicoNombre: s.tecnicoNombre ?? 'Sin técnico (Histórico)',
        instanceCount: s.instanceCount,
        estado: s.estado,
        source: s.source,
        descripcion: s.descripcion ?? '',
      })),
    };
  }
}
