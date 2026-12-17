import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CreateDicomInput,
  OrthancCreateDicomResponse,
  OrthancModifyResponse,
  OrthancStudyDetails,
  OrthancSystemInfo,
} from './orthanc.types';

@Injectable()
export class OrthancService {
  private readonly logger = new Logger(OrthancService.name);
  private readonly baseUrl: string;
  private readonly authHeader?: string;

  constructor(private readonly configService: ConfigService) {
    this.baseUrl = this.configService.getOrThrow<string>('ORTHANC_URL').replace(/\/+$/, '');
    const user = this.configService.get<string>('ORTHANC_USER', '');
    const password = this.configService.get<string>('ORTHANC_PASSWORD', '');
    if (user || password) {
      const encoded = Buffer.from(`${user}:${password}`, 'utf8').toString('base64');
      this.authHeader = `Basic ${encoded}`;
    }
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  getAuthHeader(): string | undefined {
    return this.authHeader;
  }

  private buildHeaders(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = { ...(extra ?? {}) };
    if (this.authHeader) {
      headers.Authorization = this.authHeader;
    }
    return headers;
  }

  private async requestJson<T>(path: string, init?: RequestInit): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        headers: this.buildHeaders(init?.headers as Record<string, string> | undefined),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Error conectando con Orthanc (${url}): ${msg}`);
      throw new ServiceUnavailableException(`No se pudo conectar con Orthanc (${this.baseUrl}): ${msg}`);
    }

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      this.logger.error(`Orthanc respondió ${response.status} en ${path}: ${body}`);
      throw new ServiceUnavailableException(`Orthanc respondió ${response.status} en ${path}`);
    }

    return (await response.json()) as T;
  }

  async getSystem(): Promise<OrthancSystemInfo> {
    return this.requestJson<OrthancSystemInfo>('/system');
  }

  async createDicom(input: CreateDicomInput): Promise<OrthancCreateDicomResponse> {
    const dataUri = `data:image/png;base64,${input.pngBuffer.toString('base64')}`;
    const payload: Record<string, unknown> = {
      Tags: {
        SpecificCharacterSet: 'ISO_IR 192',
        SOPClassUID: '1.2.840.10008.5.1.4.1.1.7',
        ...input.tags,
      },
      Content: dataUri,
    };

    if (input.parentStudyId) {
      payload.Parent = input.parentStudyId;
    }

    return this.requestJson<OrthancCreateDicomResponse>('/tools/create-dicom', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  async getStudy(orthancStudyId: string): Promise<OrthancStudyDetails> {
    return this.requestJson<OrthancStudyDetails>(`/studies/${encodeURIComponent(orthancStudyId)}`);
  }

  async modifyStudy(
    orthancStudyId: string,
    replaceTags: Record<string, string>,
  ): Promise<OrthancModifyResponse> {
    const result = await this.requestJson<OrthancModifyResponse>(
      `/studies/${encodeURIComponent(orthancStudyId)}/modify`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          Replace: {
            SpecificCharacterSet: 'ISO_IR 192',
            ...replaceTags,
          },
          Force: true,
          KeepSource: false,
        }),
      },
    );

    // Si la versión de Orthanc mantuvo el estudio original pese a KeepSource: false y cambió el ID, lo limpiamos.
    if (result.ID && result.ID !== orthancStudyId) {
      await this.deleteStudy(orthancStudyId).catch((err) => {
        this.logger.warn(`No se pudo eliminar el estudio previo ${orthancStudyId}: ${String(err)}`);
      });
    }

    return result;
  }

  async deleteStudy(orthancStudyId: string): Promise<void> {
    const url = `${this.baseUrl}/studies/${encodeURIComponent(orthancStudyId)}`;
    const response = await fetch(url, {
      method: 'DELETE',
      headers: this.buildHeaders(),
    });
    if (!response.ok && response.status !== 404) {
      throw new Error(`HTTP ${response.status} al eliminar estudio ${orthancStudyId}`);
    }
  }

  async getStudyPreview(orthancStudyId: string): Promise<{ buffer: Buffer; contentType: string }> {
    const study = await this.getStudy(orthancStudyId);
    let instanceId = study.Instances?.[0];

    if (!instanceId && study.Series.length > 0) {
      const series = await this.requestJson<{ Instances?: string[] }>(
        `/series/${encodeURIComponent(study.Series[0])}`,
      );
      instanceId = series.Instances?.[0];
    }

    if (!instanceId) {
      throw new ServiceUnavailableException(`El estudio ${orthancStudyId} no contiene instancias`);
    }

    return this.getInstancePreview(instanceId);
  }

  async getInstancePreview(instanceId: string): Promise<{ buffer: Buffer; contentType: string }> {
    const url = `${this.baseUrl}/instances/${encodeURIComponent(instanceId)}/preview`;
    const response = await fetch(url, {
      headers: this.buildHeaders({ Accept: 'image/png,image/jpeg,*/*' }),
    });

    if (!response.ok) {
      throw new ServiceUnavailableException(
        `No se pudo obtener miniatura de instancia ${instanceId}: HTTP ${response.status}`,
      );
    }

    const arrayBuffer = await response.arrayBuffer();
    const contentType = response.headers.get('content-type') ?? 'image/png';
    return {
      buffer: Buffer.from(arrayBuffer),
      contentType,
    };
  }

  async findPendingStudiesInOrthanc(): Promise<OrthancStudyDetails[]> {
    const ids = await this.requestJson<string[]>('/tools/find', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        Level: 'Study',
        Query: {
          PatientID: 'PENDIENTE',
        },
      }),
    });

    return Promise.all(ids.map((id) => this.getStudy(id)));
  }
}
