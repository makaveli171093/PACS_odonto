import { ConfigService } from '@nestjs/config';
import { Jimp } from 'jimp';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SexoDto } from './dto/publicar-bandeja.dto';
import { BandejaService } from './bandeja.service';

describe('BandejaService', () => {
  let tmpDir: string;
  let samplePng: Buffer;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pacs-bandeja-test-'));
    const img = new Jimp({ width: 64, height: 48, color: 0x787878ff });
    samplePng = await img.getBuffer('image/png');
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('publica múltiples placas agrupándolas bajo un solo estudio Orthanc', async () => {
    const file1 = path.join(tmpDir, 'p1.png');
    const file2 = path.join(tmpDir, 'p2.png');
    const prev1 = path.join(tmpDir, 'p1-prev.png');
    const prev2 = path.join(tmpDir, 'p2-prev.png');
    await Promise.all([
      fs.writeFile(file1, samplePng),
      fs.writeFile(file2, samplePng),
      fs.writeFile(prev1, samplePng),
      fs.writeFile(prev2, samplePng),
    ]);

    const txMock = {
      patient: {
        upsert: vi.fn().mockResolvedValue({ id: 'pat-1', matricula: '19931017LQJ' }),
      },
      study: {
        create: vi.fn().mockResolvedValue({
          id: 'study-1',
          orthancStudyId: 'orth-study-1',
          studyInstanceUid: '1.2.840.1',
          patient: { id: 'pat-1', matricula: '19931017LQJ' },
        }),
      },
      stagingItem: { updateMany: vi.fn().mockResolvedValue({ count: 2 }) },
      auditLog: { create: vi.fn().mockResolvedValue({ id: 'aud-1' }) },
    };

    const prismaMock = {
      stagingItem: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: '11111111-1111-1111-1111-111111111111',
            originalFilename: 'a.tif',
            extractedTooth: 'pza 46',
            capturedAt: new Date('2026-11-08T10:43:36.000Z'),
            originalFilePath: file1,
            previewFilePath: prev1,
          },
          {
            id: '22222222-2222-2222-2222-222222222222',
            originalFilename: 'b.tif',
            extractedTooth: 'pza 47',
            capturedAt: new Date('2026-11-08T10:44:10.000Z'),
            originalFilePath: file2,
            previewFilePath: prev2,
          },
        ]),
      },
      $transaction: vi.fn((cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
    };

    const orthancMock = {
      createDicom: vi
        .fn()
        .mockResolvedValueOnce({ ID: 'inst-1', ParentStudy: 'orth-study-1' })
        .mockResolvedValueOnce({ ID: 'inst-2', ParentStudy: 'orth-study-1' }),
      getStudy: vi.fn().mockResolvedValue({
        ID: 'orth-study-1',
        MainDicomTags: { StudyInstanceUID: '1.2.840.1' },
      }),
      deleteStudy: vi.fn(),
    };

    const configMock = {
      getOrThrow: vi.fn().mockReturnValue(tmpDir),
    } as unknown as ConfigService;

    const service = new BandejaService(
      prismaMock as never,
      orthancMock as never,
      configMock,
    );

    const result = await service.publishToPacs(
      {
        items: [
          { stagingId: '11111111-1111-1111-1111-111111111111' },
          { stagingId: '22222222-2222-2222-2222-222222222222' },
        ],
        apellidoPaterno: 'Linares',
        apellidoMaterno: 'Quispe',
        nombres: 'Jared',
        fechaNacimiento: '1993-10-17',
        sexo: SexoDto.M,
        medicoRemitente: 'Dr. Perez',
      },
      {
        id: 'tech-1',
        username: 'jared',
        nombreCompleto: 'JARED LINARES',
        role: 'TECNICO',
      },
    );

    expect(result.id).toBe('study-1');
    expect(orthancMock.createDicom).toHaveBeenCalledTimes(2);
    expect(orthancMock.createDicom.mock.calls[0][0].parentStudyId).toBeUndefined();
    expect(orthancMock.createDicom.mock.calls[1][0].parentStudyId).toBe('orth-study-1');
    expect(orthancMock.createDicom.mock.calls[0][0].tags.PatientID).toBe('19931017LQJ');
    expect(orthancMock.createDicom.mock.calls[0][0].tags.OperatorsName).toBe('JARED LINARES');
    expect(orthancMock.createDicom.mock.calls[1][0].tags.PatientID).toBeUndefined();
    expect(orthancMock.createDicom.mock.calls[1][0].tags.PatientBirthDate).toBeUndefined();
  });
});
