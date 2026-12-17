import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, StagingStatus } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { AuthenticatedTechnician } from '../auth/auth.service';
import { createPreviewPng, normalizeToLosslessPng } from '../common/image.util';
import {
  buildNombreCompleto,
  computeMatricula,
  formatDicomDate,
  formatDicomPatientName,
  formatDicomTime,
  isoDateToDicomDate,
  splitFullName,
} from '../common/matricula.util';
import { OrthancService } from '../orthanc/orthanc.service';
import { PrismaService } from '../prisma/prisma.service';
import { IngestaBandejaDto } from './dto/ingesta-bandeja.dto';
import { PublicarBandejaDto } from './dto/publicar-bandeja.dto';

export interface StagingItemResponse {
  id: string;
  originalFilename: string;
  extractedName: string | null;
  extractedTooth: string | null;
  suggestedNameParts: ReturnType<typeof splitFullName> | null;
  capturedAt: string;
  width: number;
  height: number;
  previewUrl: string;
  originalUrl: string;
  matchingPatients: Array<{
    id: string;
    matricula: string;
    apellidoPaterno: string;
    apellidoMaterno: string;
    nombres: string;
    nombreCompleto: string;
    fechaNacimiento: string | null;
    sexo: string | null;
  }>;
}

@Injectable()
export class BandejaService {
  private readonly logger = new Logger(BandejaService.name);
  private readonly stagingDir: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly orthanc: OrthancService,
    private readonly configService: ConfigService,
  ) {
    this.stagingDir = path.resolve(this.configService.getOrThrow<string>('STAGING_DIR'));
  }

  private async ensureStagingDir(): Promise<void> {
    await fs.mkdir(this.stagingDir, { recursive: true });
  }

  async ingestFile(
    file: Express.Multer.File,
    dto: IngestaBandejaDto,
  ): Promise<{ id: string; deduplicated: boolean }> {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('El archivo de imagen es obligatorio');
    }

    const fileHash =
      dto.fileHash?.trim() || createHash('sha256').update(file.buffer).digest('hex');

    const existing = await this.prisma.stagingItem.findUnique({
      where: { fileHash },
    });
    if (existing) {
      return { id: existing.id, deduplicated: true };
    }

    await this.ensureStagingDir();

    // Conversión sin pérdida a PNG preservando resolución original (sin binarios nativos).
    const { pngBuffer: originalPng, width, height } = await normalizeToLosslessPng(file.buffer);
    const previewPng = await createPreviewPng(originalPng, 420);

    const id = randomUUID();
    const originalFilePath = path.join(this.stagingDir, `${id}-original.png`);
    const previewFilePath = path.join(this.stagingDir, `${id}-preview.png`);

    await Promise.all([
      fs.writeFile(originalFilePath, originalPng),
      fs.writeFile(previewFilePath, previewPng),
    ]);

    const capturedAt = dto.capturedAt ? new Date(dto.capturedAt) : new Date();
    const originalFilename = dto.originalFilename?.trim() || file.originalname || `${id}.png`;

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const item = await tx.stagingItem.create({
          data: {
            id,
            originalFilename,
            extractedName: dto.extractedName?.trim().toUpperCase() || null,
            extractedTooth: dto.extractedTooth?.trim() || null,
            capturedAt: Number.isNaN(capturedAt.getTime()) ? new Date() : capturedAt,
            sourcePath: dto.sourcePath?.trim() || null,
            fileHash,
            originalFilePath,
            previewFilePath,
            width,
            height,
            status: StagingStatus.PENDIENTE,
          },
        });

        await tx.auditLog.create({
          data: {
            action: 'STAGING_INGESTED',
            entityType: 'StagingItem',
            entityId: item.id,
            details: {
              originalFilename,
              extractedName: item.extractedName,
              extractedTooth: item.extractedTooth,
            },
          },
        });

        return item;
      });

      return { id: created.id, deduplicated: false };
    } catch (error) {
      await Promise.all([
        fs.unlink(originalFilePath).catch(() => undefined),
        fs.unlink(previewFilePath).catch(() => undefined),
      ]);
      throw error;
    }
  }

  async listPending(): Promise<StagingItemResponse[]> {
    const items = await this.prisma.stagingItem.findMany({
      where: { status: StagingStatus.PENDIENTE },
      orderBy: { capturedAt: 'desc' },
    });

    const results: StagingItemResponse[] = [];
    for (const item of items) {
      const suggestedNameParts = item.extractedName ? splitFullName(item.extractedName) : null;
      let matchingPatients: StagingItemResponse['matchingPatients'] = [];

      if (item.extractedName) {
        const searchTerms = item.extractedName.split(/\s+/).filter((t) => t.length >= 2);
        const matches = await this.prisma.patient.findMany({
          where:
            searchTerms.length > 0
              ? {
                  AND: searchTerms.slice(0, 3).map((term) => ({
                    nombreCompleto: { contains: term, mode: 'insensitive' as const },
                  })),
                }
              : {
                  nombreCompleto: { contains: item.extractedName, mode: 'insensitive' },
                },
          take: 5,
          orderBy: { updatedAt: 'desc' },
        });

        matchingPatients = matches.map((p) => ({
          id: p.id,
          matricula: p.matricula,
          apellidoPaterno: p.apellidoPaterno,
          apellidoMaterno: p.apellidoMaterno,
          nombres: p.nombres,
          nombreCompleto: p.nombreCompleto,
          fechaNacimiento: p.fechaNacimiento ? p.fechaNacimiento.toISOString().slice(0, 10) : null,
          sexo: p.sexo ?? null,
        }));
      }

      results.push({
        id: item.id,
        originalFilename: item.originalFilename,
        extractedName: item.extractedName,
        extractedTooth: item.extractedTooth,
        suggestedNameParts,
        capturedAt: item.capturedAt.toISOString(),
        width: item.width,
        height: item.height,
        previewUrl: `/api/bandeja/${item.id}/imagen?variant=preview`,
        originalUrl: `/api/bandeja/${item.id}/imagen?variant=original`,
        matchingPatients,
      });
    }

    return results;
  }

  async getImageBuffer(
    id: string,
    variant: 'preview' | 'original',
  ): Promise<Buffer> {
    const item = await this.prisma.stagingItem.findUnique({ where: { id } });
    if (!item || item.status !== StagingStatus.PENDIENTE) {
      throw new NotFoundException(`Elemento pendiente ${id} no encontrado`);
    }

    const filePath = variant === 'preview' ? item.previewFilePath : item.originalFilePath;
    try {
      return await fs.readFile(filePath);
    } catch {
      throw new NotFoundException(`Archivo de imagen no disponible para ${id}`);
    }
  }

  async discardItem(id: string, technician?: AuthenticatedTechnician): Promise<{ deleted: true }> {
    const item = await this.prisma.stagingItem.findUnique({ where: { id } });
    if (!item || item.status !== StagingStatus.PENDIENTE) {
      throw new NotFoundException(`Elemento pendiente ${id} no encontrado`);
    }

    await this.prisma.$transaction([
      this.prisma.stagingItem.update({
        where: { id },
        data: { status: StagingStatus.DESCARTADO },
      }),
      this.prisma.auditLog.create({
        data: {
          action: 'STAGING_DISCARDED',
          entityType: 'StagingItem',
          entityId: id,
          details: {
            originalFilename: item.originalFilename,
            ...(technician
              ? { technicianId: technician.id, tecnicoNombre: technician.nombreCompleto }
              : {}),
          },
        },
      }),
    ]);

    await Promise.all([
      fs.unlink(item.originalFilePath).catch(() => undefined),
      fs.unlink(item.previewFilePath).catch(() => undefined),
    ]);

    return { deleted: true };
  }

  async publishToPacs(dto: PublicarBandejaDto, technician: AuthenticatedTechnician) {
    const stagingIds = dto.items.map((item) => item.stagingId);
    const uniqueIds = new Set(stagingIds);
    if (uniqueIds.size !== stagingIds.length) {
      throw new BadRequestException('No se permiten stagingId duplicados en la misma publicación');
    }

    const stagingItems = await this.prisma.stagingItem.findMany({
      where: {
        id: { in: stagingIds },
        status: StagingStatus.PENDIENTE,
      },
    });

    if (stagingItems.length !== stagingIds.length) {
      throw new NotFoundException(
        'Una o más placas seleccionadas no existen o ya fueron procesadas',
      );
    }

    const itemById = new Map(stagingItems.map((s) => [s.id, s]));

    const apellidoPaterno = dto.apellidoPaterno.trim().toUpperCase();
    const apellidoMaterno = (dto.apellidoMaterno ?? '').trim().toUpperCase();
    const nombres = dto.nombres.trim().toUpperCase();
    const nombreCompleto = buildNombreCompleto(apellidoPaterno, apellidoMaterno, nombres);
    const medicoRemitente = dto.medicoRemitente.trim().toUpperCase();
    const matricula = (
      dto.matricula?.trim().toUpperCase() ||
      computeMatricula({
        apellidoPaterno,
        apellidoMaterno,
        nombres,
        fechaNacimiento: dto.fechaNacimiento,
        sexo: dto.sexo,
      })
    ).replace(/\s+/g, '');

    if (!matricula) {
      throw new BadRequestException('No se pudo determinar la matrícula del paciente');
    }

    const firstCapturedAt = stagingItems.reduce(
      (min, cur) => (cur.capturedAt < min ? cur.capturedAt : min),
      stagingItems[0].capturedAt,
    );

    const studyDate = formatDicomDate(firstCapturedAt);
    const studyTime = formatDicomTime(firstCapturedAt);
    const dicomPatientName = formatDicomPatientName(apellidoPaterno, apellidoMaterno, nombres);
    const dicomBirthDate = isoDateToDicomDate(dto.fechaNacimiento);

    const descriptions = dto.items
      .map((item) => item.descripcion?.trim() || itemById.get(item.stagingId)?.extractedTooth || '')
      .filter(Boolean);
    const studyDescription =
      dto.descripcionGeneral?.trim() ||
      (descriptions.length > 0 ? Array.from(new Set(descriptions)).join(', ') : 'RX DENTAL');

    let firstOrthancStudyId: string | undefined;

    try {
      for (let i = 0; i < dto.items.length; i++) {
        const entry = dto.items[i];
        const staging = itemById.get(entry.stagingId)!;
        const pngBuffer = await this.resolvePngBuffer(staging.originalFilePath, entry.editedImageBase64);

        const seriesDescription =
          entry.descripcion?.trim() || staging.extractedTooth || `Placa ${i + 1}`;

        const tags: Record<string, string> =
          i === 0
            ? {
                PatientID: matricula,
                PatientName: dicomPatientName,
                PatientBirthDate: dicomBirthDate,
                PatientSex: dto.sexo,
                ReferringPhysicianName: medicoRemitente,
                Modality: 'IO',
                OperatorsName: technician.nombreCompleto,
                StudyDate: studyDate,
                StudyTime: studyTime,
                StudyDescription: studyDescription,
                SeriesDescription: seriesDescription,
                InstanceNumber: String(i + 1),
              }
            : {
                Modality: 'IO',
                SeriesDescription: seriesDescription,
                InstanceNumber: String(i + 1),
              };

        const created = await this.orthanc.createDicom({
          pngBuffer,
          parentStudyId: i === 0 ? undefined : firstOrthancStudyId,
          tags,
        });

        if (i === 0) {
          firstOrthancStudyId = created.ParentStudy;
        }
      }
    } catch (error) {
      if (firstOrthancStudyId) {
        await this.orthanc.deleteStudy(firstOrthancStudyId).catch((err) => {
          this.logger.warn(`No se pudo revertir estudio Orthanc ${firstOrthancStudyId}: ${String(err)}`);
        });
      }
      throw error;
    }

    if (!firstOrthancStudyId) {
      throw new BadRequestException('No se generó ningún estudio en Orthanc');
    }

    const orthancStudy = await this.orthanc.getStudy(firstOrthancStudyId);
    const studyInstanceUid = orthancStudy.MainDicomTags.StudyInstanceUID;

    const fechaNacimientoDate = new Date(`${dto.fechaNacimiento}T00:00:00.000Z`);

    const studyRecord = await this.prisma.$transaction(async (tx) => {
      const patient = await tx.patient.upsert({
        where: { matricula },
        update: {
          apellidoPaterno,
          apellidoMaterno,
          nombres,
          nombreCompleto,
          fechaNacimiento: fechaNacimientoDate,
          sexo: dto.sexo,
          isHistoricalTemp: false,
        },
        create: {
          matricula,
          apellidoPaterno,
          apellidoMaterno,
          nombres,
          nombreCompleto,
          fechaNacimiento: fechaNacimientoDate,
          sexo: dto.sexo,
          isHistoricalTemp: false,
        },
      });

      const study = await tx.study.create({
        data: {
          orthancStudyId: firstOrthancStudyId!,
          studyInstanceUid,
          patientId: patient.id,
          technicianId: technician.id,
          tecnicoNombre: technician.nombreCompleto,
          medicoRemitente,
          descripcion: studyDescription,
          modality: 'IO',
          studyDate,
          studyTime,
          instanceCount: dto.items.length,
          estado: 'ASIGNADO',
          source: 'NEW_IDA',
        },
        include: { patient: true },
      });

      await tx.stagingItem.updateMany({
        where: { id: { in: stagingIds } },
        data: {
          status: StagingStatus.PUBLICADO,
          studyId: study.id,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'STUDY_PUBLISHED',
          entityType: 'Study',
          entityId: study.id,
          details: {
            orthancStudyId: firstOrthancStudyId,
            studyInstanceUid,
            matricula,
            medicoRemitente,
            technicianId: technician.id,
            tecnicoNombre: technician.nombreCompleto,
            instanceCount: dto.items.length,
            stagingIds,
          } as Prisma.InputJsonValue,
        },
      });

      return study;
    });

    // Limpieza de archivos temporales de staging tras confirmar persistencia.
    await Promise.all(
      stagingItems.flatMap((item) => [
        fs.unlink(item.originalFilePath).catch(() => undefined),
        fs.unlink(item.previewFilePath).catch(() => undefined),
      ]),
    );

    return studyRecord;
  }

  private async resolvePngBuffer(
    originalFilePath: string,
    editedImageBase64?: string,
  ): Promise<Buffer> {
    if (!editedImageBase64) {
      return fs.readFile(originalFilePath);
    }

    const base64Body = editedImageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const rawBuffer = Buffer.from(base64Body, 'base64');
    if (rawBuffer.length === 0) {
      throw new BadRequestException('La imagen editada enviada está vacía');
    }

    const { pngBuffer } = await normalizeToLosslessPng(rawBuffer);
    return pngBuffer;
  }
}
