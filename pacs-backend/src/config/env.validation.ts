export interface AppEnv {
  PORT: number;
  DATABASE_URL: string;
  ORTHANC_URL: string;
  ORTHANC_USER: string;
  ORTHANC_PASSWORD: string;
  STAGING_DIR: string;
  CORS_ORIGIN: string;
  MAX_UPLOAD_MB: number;
  AUTH_SECRET: string;
  INITIAL_ADMIN_USER: string;
  INITIAL_ADMIN_PASSWORD: string;
  INITIAL_ADMIN_NAME: string;
}

export function validateEnv(config: Record<string, unknown>): AppEnv {
  const databaseUrl = String(config.DATABASE_URL ?? '').trim();
  if (!databaseUrl) {
    throw new Error('DATABASE_URL es obligatorio en .env');
  }

  const orthancUrl = String(config.ORTHANC_URL ?? '').trim().replace(/\/+$/, '');
  if (!orthancUrl) {
    throw new Error('ORTHANC_URL es obligatorio en .env');
  }

  const port = Number(config.PORT ?? 3001);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`PORT inválido: ${String(config.PORT)}`);
  }

  const maxUploadMb = Number(config.MAX_UPLOAD_MB ?? 40);
  if (!Number.isFinite(maxUploadMb) || maxUploadMb <= 0) {
    throw new Error(`MAX_UPLOAD_MB inválido: ${String(config.MAX_UPLOAD_MB)}`);
  }

  return {
    PORT: port,
    DATABASE_URL: databaseUrl,
    ORTHANC_URL: orthancUrl,
    ORTHANC_USER: String(config.ORTHANC_USER ?? '').trim(),
    ORTHANC_PASSWORD: String(config.ORTHANC_PASSWORD ?? '').trim(),
    STAGING_DIR: String(config.STAGING_DIR ?? './storage/staging').trim() || './storage/staging',
    CORS_ORIGIN: String(config.CORS_ORIGIN ?? '*').trim() || '*',
    MAX_UPLOAD_MB: maxUploadMb,
    AUTH_SECRET: String(config.AUTH_SECRET ?? 'rx-dental-default-secret').trim() || 'rx-dental-default-secret',
    INITIAL_ADMIN_USER: String(config.INITIAL_ADMIN_USER ?? 'admin').trim() || 'admin',
    INITIAL_ADMIN_PASSWORD: String(config.INITIAL_ADMIN_PASSWORD ?? 'admin123').trim() || 'admin123',
    INITIAL_ADMIN_NAME: String(config.INITIAL_ADMIN_NAME ?? 'Administrador RX').trim() || 'Administrador RX',
  };
}
