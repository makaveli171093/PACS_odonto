import chokidar from 'chokidar';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import sharp from 'sharp';
import { loadConfig, WatcherConfig } from './config';
import { StructuredLogger } from './logger';
import { isSupportedImage, parseImageFilename } from './parser';
import { WatcherStateStore } from './state';

const inProgressPaths = new Set<string>();

async function walkSupportedFiles(dir: string): Promise<string[]> {
  const results: string[] = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = await walkSupportedFiles(fullPath);
      results.push(...nested);
    } else if (entry.isFile() && isSupportedImage(fullPath)) {
      results.push(fullPath);
    }
  }
  return results;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class PermanentImageError extends Error {}

async function convertToLosslessPng(filePath: string): Promise<{ png: Buffer; hash: string }> {
  let rawBuffer: Buffer;
  try {
    rawBuffer = await fs.readFile(filePath);
  } catch (error) {
    throw new Error(`No se pudo leer ${filePath}: ${String(error)}`);
  }

  const hash = createHash('sha256').update(rawBuffer).digest('hex');

  try {
    const png = await sharp(rawBuffer, { limitInputPixels: false })
      .png({ compressionLevel: 6 })
      .toBuffer();
    return { png, hash };
  } catch (error) {
    throw new PermanentImageError(
      `Archivo corrupto o formato de imagen inválido (${path.basename(filePath)}): ${String(error)}`,
    );
  }
}

async function uploadToStaging(
  config: WatcherConfig,
  filePath: string,
  pngBuffer: Buffer,
  fileHash: string,
  mtime: Date,
): Promise<void> {
  const filename = path.basename(filePath);
  const parsed = parseImageFilename(filename);
  const capturedAt = parsed.capturedAt ?? mtime;

  const form = new FormData();
  const blob = new Blob([new Uint8Array(pngBuffer)], { type: 'image/png' });
  form.append('file', blob, `${path.basename(filename, path.extname(filename))}.png`);
  form.append('originalFilename', filename);
  if (parsed.extractedName) {
    form.append('extractedName', parsed.extractedName);
  }
  if (parsed.extractedTooth) {
    form.append('extractedTooth', parsed.extractedTooth);
  }
  form.append('capturedAt', capturedAt.toISOString());
  form.append('sourcePath', filePath);
  form.append('fileHash', fileHash);

  const response = await fetch(`${config.pacsBackendUrl}/api/bandeja/ingesta`, {
    method: 'POST',
    body: form,
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Backend respondió HTTP ${response.status}: ${body}`);
  }
}

async function processFile(
  filePath: string,
  config: WatcherConfig,
  state: WatcherStateStore,
  logger: StructuredLogger,
): Promise<void> {
  if (!isSupportedImage(filePath) || inProgressPaths.has(filePath)) {
    return;
  }

  inProgressPaths.add(filePath);
  try {
    const stat = await fs.stat(filePath).catch(() => null);
    if (!stat || !stat.isFile() || stat.size === 0) {
      return;
    }

    if (state.hasProcessed(filePath, stat.size, stat.mtimeMs)) {
      return;
    }

    let converted: { png: Buffer; hash: string };
    try {
      converted = await convertToLosslessPng(filePath);
    } catch (error) {
      if (error instanceof PermanentImageError) {
        logger.error(error.message, { filePath });
        await state.mark(filePath, {
          fileHash: `corrupt:${stat.size}:${stat.mtimeMs}`,
          size: stat.size,
          mtimeMs: stat.mtimeMs,
          processedAt: new Date().toISOString(),
          status: 'corrupt',
        });
        return;
      }
      throw error;
    }

    if (state.hasHash(converted.hash)) {
      await state.mark(filePath, {
        fileHash: converted.hash,
        size: stat.size,
        mtimeMs: stat.mtimeMs,
        processedAt: new Date().toISOString(),
        status: 'uploaded',
      });
      return;
    }

    let lastError: unknown;
    for (let attempt = 1; attempt <= config.retryMaxAttempts; attempt++) {
      try {
        await uploadToStaging(config, filePath, converted.png, converted.hash, stat.mtime);
        await state.mark(filePath, {
          fileHash: converted.hash,
          size: stat.size,
          mtimeMs: stat.mtimeMs,
          processedAt: new Date().toISOString(),
          status: 'uploaded',
        });
        logger.info('Placa enviada a bandeja de staging (modo no destructivo)', {
          filePath,
          attempt,
        });
        return;
      } catch (error) {
        lastError = error;
        const delayMs = config.retryBaseMs * Math.pow(2, attempt - 1);
        logger.warn(`Fallo intento ${attempt}/${config.retryMaxAttempts} al subir placa`, {
          filePath,
          error: error instanceof Error ? error.message : String(error),
          nextRetryMs: attempt < config.retryMaxAttempts ? delayMs : 0,
        });
        if (attempt < config.retryMaxAttempts) {
          await sleep(delayMs);
        }
      }
    }

    logger.error('No se pudo subir la placa tras reintentos; queda pendiente para reescaneo', {
      filePath,
      error: lastError instanceof Error ? lastError.message : String(lastError),
    });
  } finally {
    inProgressPaths.delete(filePath);
  }
}

async function seedBaselineIfFirstRun(
  config: WatcherConfig,
  state: WatcherStateStore,
  logger: StructuredLogger,
): Promise<void> {
  const existingFiles = await walkSupportedFiles(config.watchDir);
  for (const filePath of existingFiles) {
    const stat = await fs.stat(filePath).catch(() => null);
    if (!stat || !stat.isFile()) continue;
    await state.mark(filePath, {
      fileHash: `baseline:${stat.size}:${stat.mtimeMs}`,
      size: stat.size,
      mtimeMs: stat.mtimeMs,
      processedAt: new Date().toISOString(),
      status: 'baseline',
    });
  }
  logger.info('Baseline inicial registrado sin subir archivos previos de New IDA', {
    count: existingFiles.length,
    watchDir: config.watchDir,
  });
}

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = new StructuredLogger(config.logDir);
  await fs.mkdir(config.watchDir, { recursive: true });

  const state = new WatcherStateStore(config.stateFile);
  const { existedOnBoot } = await state.init();

  if (!existedOnBoot && config.ignoreExistingOnFirstRun) {
    await seedBaselineIfFirstRun(config, state, logger);
  }

  logger.info('Iniciando rx-watcher en modo no destructivo', {
    watchDir: config.watchDir,
    pacsBackendUrl: config.pacsBackendUrl,
  });

  const watcher = chokidar.watch(config.watchDir, {
    ignoreInitial: false,
    persistent: true,
    depth: 5,
    awaitWriteFinish: {
      stabilityThreshold: config.stabilityThresholdMs,
      pollInterval: config.pollIntervalMs,
    },
  });

  watcher.on('add', (filePath) => {
    void processFile(path.resolve(filePath), config, state, logger);
  });

  watcher.on('error', (error) => {
    logger.error('Error en chokidar watcher', {
      error: error instanceof Error ? error.message : String(error),
    });
  });

  // Reescaneo periódico para recuperar archivos que fallaron por caída temporal de red/backend.
  const rescanTimer = setInterval(() => {
    void (async () => {
      try {
        const files = await walkSupportedFiles(config.watchDir);
        for (const filePath of files) {
          await processFile(path.resolve(filePath), config, state, logger);
        }
      } catch (error) {
        logger.warn('Error en reescaneo periódico', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    })();
  }, config.rescanIntervalMs);

  const shutdown = () => {
    clearInterval(rescanTimer);
    void watcher.close().then(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

void main();
