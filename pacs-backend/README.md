# pacs-backend

API puente en NestJS + Prisma (PostgreSQL) conectada a Orthanc PACS.

## Requisitos
- Node.js 20+ (probado en 24.x)
- PostgreSQL 16 (nativo en Windows o con `docker compose up -d`)
- Servidor Orthanc 1.13.1 accesible en la LAN (`ORTHANC_URL`)

## Instalación y arranque
```powershell
npm install
copy .env.example .env
# Ajustar DATABASE_URL y ORTHANC_URL en .env
npx prisma generate
npx prisma migrate dev --name init
npm run build
npm run start:prod
```

Si usas Docker para PostgreSQL:
```powershell
docker compose up -d
```

## Endpoints principales
- `GET /api/health` — Estado de PostgreSQL y Orthanc
- `POST /api/bandeja/ingesta` — Recibe placas desde `rx-watcher` (staging)
- `GET /api/bandeja` — Lista de placas pendientes de revisión/retoque
- `GET /api/bandeja/:id/imagen?variant=preview|original` — Imagen para bandeja/editor
- `POST /api/bandeja/publicar` — Publica 1 o varias placas retocadas como un estudio único en Orthanc + PostgreSQL
- `DELETE /api/bandeja/:id` — Descarta una placa pendiente
- `GET /api/estudios` — Búsqueda por nombre, matrícula, médico remitente, estado y fecha
- `GET /api/estudios/:id/preview` — Miniatura proxied desde Orthanc
- `POST /api/estudios/importar-historico` — Importación agrupada de estudios históricos
- `PATCH /api/estudios/:id/completar` — Completa datos/matrícula de un estudio histórico y actualiza Orthanc
- `GET /api/pacientes` y `GET /api/medicos` — Autocompletado clínico
- `/orthanc-proxy/*` — Proxy transparente hacia Stone Web Viewer y DICOMweb sin CORS
