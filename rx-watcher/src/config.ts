import * as dotenv from 'dotenv';
import * as path from 'node:path';

dotenv.config();

export interface WatcherConfig {
  watchDir: string;
  pacsBackendUrl: string;
  stateFile: string;
  logDir: string;
  ignoreExistingOnFirstRun: boolean;
  stabilityThresholdMs: number;
  pollIntervalMs: number;
  retryMaxAttempts: number;
  retryBaseMs: number;
  rescanIntervalMs: number;
}

function readPositiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Variable ${name} inválida: ${raw}`);
  }
  return parsed;
}

export function loadConfig(): WatcherConfig {
  const watchDir = (process.env.WATCH_DIR ?? '').trim();
  if (!watchDir) {
    throw new Error('WATCH_DIR es obligatorio en .env');
  }

  const pacsBackendUrl = (process.env.PACS_BACKEND_URL ?? '').trim().replace(/\/+$/, '');
  if (!pacsBackendUrl) {
    throw new Error('PACS_BACKEND_URL es obligatorio en .env');
  }

  return {
    watchDir: path.resolve(watchDir),
    pacsBackendUrl,
    stateFile: path.resolve((process.env.STATE_FILE ?? './data/processed-files.json').trim()),
    logDir: path.resolve((process.env.LOG_DIR ?? './logs').trim()),
    ignoreExistingOnFirstRun:
      String(process.env.IGNORE_EXISTING_ON_FIRST_RUN ?? 'true').toLowerCase() === 'true',
    stabilityThresholdMs: readPositiveInt('STABILITY_THRESHOLD_MS', 1500),
    pollIntervalMs: readPositiveInt('POLL_INTERVAL_MS', 200),
    retryMaxAttempts: readPositiveInt('RETRY_MAX_ATTEMPTS', 5),
    retryBaseMs: readPositiveInt('RETRY_BASE_MS', 2000),
    rescanIntervalMs: readPositiveInt('RESCAN_INTERVAL_MS', 60000),
  };
}
