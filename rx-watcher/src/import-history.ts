import { createHash } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import sharp from 'sharp';
import { loadConfig } from './config';
import { extractToothNote, isSupportedImage } from './parser';

interface HistoricalFileEntry {
  filePath: string;
  filename: string;
  size: number;
  mtime: Date;
}

interface HistoricalGroup {
  groupKey: string;
  sourceGroupHash: string;
  medicoRemitente: string;
  patientName: string;
  studyDate: string;
  studyTime: string;
  descripcion: string;
  files: HistoricalFileEntry[];
}

function parseCliArgs(argv: string[]) {
  let rootDir = '';
  let dryRun = false;
  let stateFile = path.resolve('./data/import-history-state.json');

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--dir' && argv[i + 1]) {
      rootDir = path.resolve(argv[++i]);
    } else if (arg === '--state' && argv[i + 1]) {
      stateFile = path.resolve(argv[++i]);
    }
  }

  if (!rootDir) {
    throw new Error(
      'Uso: npm run import-history -- --dir "C:\\Ruta\\CarpetaHistorica" [--dry-run]',
    );
  }

  return { rootDir, dryRun, stateFile };
}

function toDicomDate(d: Date): string {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

function toDicomTime(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`;
}

async function collectImages(dir: string): Promise<string[]> {
  const out: string[] = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await collectImages(full)));
    } else if (entry.isFile() && isSupportedImage(full)) {
      out.push(full);
    }
  }
  return out;
}

/**
 * Estructura esperada:
 * <ROOT>/<Nombre del Medico>/<Nombre del Paciente>/<estudio(s)>.tif
 * Agrupa por (medico, paciente, YYYYMMDD de modificación del archivo).
 */
async function buildGroups(rootDir: string): Promise<HistoricalGroup[]> {
  const doctorDirs = await fs.readdir(rootDir, { withFileTypes: true });
  const groupedMap = new Map<string, HistoricalFileEntry[] & { medico: string; paciente: string }>();

  for (const docEntry of doctorDirs) {
    if (!docEntry.isDirectory()) continue;
    const medicoRemitente = docEntry.name.trim();
    const medicoPath = path.join(rootDir, docEntry.name);
    const patientEntries = await fs.readdir(medicoPath, { withFileTypes: true });

    for (const patEntry of patientEntries) {
      const patPath = path.join(medicoPath, patEntry.name);

      if (patEntry.isDirectory()) {
        const patientName = patEntry.name.trim();
        const images = await collectImages(patPath);

        for (const filePath of images) {
          const stat = await fs.stat(filePath);
          const day = toDicomDate(stat.mtime);
          const key = `${medicoRemitente.toUpperCase()}||${patientName.toUpperCase()}||${day}`;
          let bucket = groupedMap.get(key);
          if (!bucket) {
            bucket = Object.assign([], { medico: medicoRemitente, paciente: patientName });
            groupedMap.set(key, bucket);
          }
          bucket.push({
            filePath,
            filename: path.basename(filePath),
            size: stat.size,
            mtime: stat.mtime,
          });
        }
      } else if (patEntry.isFile() && isSupportedImage(patPath)) {
        // Fallback si algún archivo quedó suelto directo bajo la carpeta del médico
        const stat = await fs.stat(patPath);
        const stem = path.basename(patEntry.name, path.extname(patEntry.name));
        const { cleanText } = extractToothNote(stem);
        const patientName = (cleanText || stem).trim();
        const day = toDicomDate(stat.mtime);
        const key = `${medicoRemitente.toUpperCase()}||${patientName.toUpperCase()}||${day}`;
        let bucket = groupedMap.get(key);
        if (!bucket) {
          bucket = Object.assign([], { medico: medicoRemitente, paciente: patientName });
          groupedMap.set(key, bucket);
        }
        bucket.push({
          filePath: patPath,
          filename: patEntry.name,
          size: stat.size,
          mtime: stat.mtime,
        });
      }
    }
  }

  const groups: HistoricalGroup[] = [];
  for (const [groupKey, bucket] of groupedMap.entries()) {
    bucket.sort((a, b) => a.mtime.getTime() - b.mtime.getTime());
    const firstMtime = bucket[0].mtime;
    const toothNotes = bucket
      .map((f) => extractToothNote(path.basename(f.filename, path.extname(f.filename))).tooth)
      .filter((t): t is string => Boolean(t));

    const signature = bucket.map((f) => `${f.filename}:${f.size}:${f.mtime.getTime()}`).join('|');
    const sourceGroupHash = createHash('sha256')
      .update(`${groupKey}||${signature}`)
      .digest('hex');

    groups.push({
      groupKey,
      sourceGroupHash,
      medicoRemitente: bucket.medico,
      patientName: bucket.paciente,
      studyDate: toDicomDate(firstMtime),
      studyTime: toDicomTime(firstMtime),
      descripcion:
        toothNotes.length > 0 ? Array.from(new Set(toothNotes)).join(', ') : 'HISTORICO RX',
      files: bucket,
    });
  }

  return groups.sort((a, b) => a.studyDate.localeCompare(b.studyDate));
}

async function loadImportedHashes(stateFile: string): Promise<Set<string>> {
  try {
    const raw = await fs.readFile(stateFile, 'utf8');
    const parsed = JSON.parse(raw) as { imported?: string[] };
    return new Set(parsed.imported ?? []);
  } catch {
    return new Set();
  }
}

async function saveImportedHashes(stateFile: string, imported: Set<string>): Promise<void> {
  await fs.mkdir(path.dirname(stateFile), { recursive: true });
  await fs.writeFile(
    stateFile,
    JSON.stringify({ imported: Array.from(imported) }, null, 2),
    'utf8',
  );
}

async function main(): Promise<void> {
  const { rootDir, dryRun, stateFile } = parseCliArgs(process.argv.slice(2));
  const config = loadConfig();

  console.log(`Escaneando carpeta histórica: ${rootDir}`);
  const groups = await buildGroups(rootDir);
  const totalFiles = groups.reduce((acc, g) => acc + g.files.length, 0);
  const doctors = new Set(groups.map((g) => g.medicoRemitente.toUpperCase()));

  console.log(
    `Resumen: ${groups.length} estudio(s) agrupados | ${totalFiles} placa(s) | ${doctors.size} médico(s)`,
  );

  if (dryRun) {
    for (const g of groups) {
      console.log(
        `[DRY-RUN] Médico="${g.medicoRemitente}" | Paciente="${g.patientName}" | Fecha=${g.studyDate} ${g.studyTime} | Placas=${g.files.length} | Desc="${g.descripcion}"`,
      );
    }
    return;
  }

  const imported = await loadImportedHashes(stateFile);
  let successCount = 0;
  let skippedCount = 0;
  let errorCount = 0;

  for (const group of groups) {
    if (imported.has(group.sourceGroupHash)) {
      skippedCount++;
      continue;
    }

    try {
      const form = new FormData();
      form.append('medicoRemitente', group.medicoRemitente);
      form.append('patientName', group.patientName);
      form.append('studyDate', group.studyDate);
      form.append('studyTime', group.studyTime);
      form.append('descripcion', group.descripcion);
      form.append('sourceGroupHash', group.sourceGroupHash);

      for (const fileEntry of group.files) {
        const raw = await fs.readFile(fileEntry.filePath);
        const png = await sharp(raw, { limitInputPixels: false })
          .png({ compressionLevel: 6 })
          .toBuffer();
        const blob = new Blob([new Uint8Array(png)], { type: 'image/png' });
        const pngName = `${path.basename(fileEntry.filename, path.extname(fileEntry.filename))}.png`;
        form.append('files', blob, pngName);
      }

      const response = await fetch(`${config.pacsBackendUrl}/api/estudios/importar-historico`, {
        method: 'POST',
        body: form,
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(`HTTP ${response.status}: ${text}`);
      }

      imported.add(group.sourceGroupHash);
      await saveImportedHashes(stateFile, imported);
      successCount++;
      console.log(
        `[OK] ${group.medicoRemitente} / ${group.patientName} (${group.studyDate}) -> ${group.files.length} placa(s)`,
      );
    } catch (error) {
      errorCount++;
      console.error(
        `[ERROR] ${group.medicoRemitente} / ${group.patientName} (${group.studyDate}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  console.log(
    `Finalizado: ${successCount} importados, ${skippedCount} ya existentes, ${errorCount} con error.`,
  );
  if (errorCount > 0) {
    process.exitCode = 1;
  }
}

void main();
