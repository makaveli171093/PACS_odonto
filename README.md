# Sistema Local DICOM/PACS Odontológico (RX Dental)

Arquitectura desacoplada en 3 proyectos independientes para poder desplegarse en un solo servidor o en máquinas separadas dentro de la LAN:

- `rx-watcher/` — Agente no destructivo en Node.js + TypeScript (PM2) para la laptop de Rayos X (`New IDA`) + CLI de migración histórica agrupada.
- `pacs-backend/` — API puente en NestJS + TypeScript + Prisma (PostgreSQL) + `sharp` + proxy a Orthanc/Stone Web Viewer.
- `pacs-frontend/` — Estación clínica web en React + Vite + TypeScript con editor de retoque (recorte, brillo, contraste, rotación, escala), cálculo automático de matrícula y visor Stone Web Viewer incrustado.

## Orden recomendado de despliegue en producción (PC vacía / LAN)

1. **PostgreSQL + `pacs-backend` (Servidor PACS / `192.168.207.19` u otro servidor LAN)**
   - Instalar PostgreSQL 16 (o ejecutar `docker compose up -d` dentro de `pacs-backend/`).
   - En `pacs-backend/`: configurar `.env` (`DATABASE_URL`, `ORTHANC_URL="http://192.168.207.19:8042"`), ejecutar:
     ```powershell
     npm install
     npx prisma generate
     npx prisma migrate deploy
     npm run build
     npm run start:prod
     ```

2. **`pacs-frontend` (en el mismo servidor o en otra máquina)**
   - Configurar `.env` (`VITE_API_TARGET` para dev o `VITE_API_BASE_URL` si apunta a otra IP).
   - Ejecutar `npm install`, `npm run build`, y servir `dist/` (o `npm run preview`).

3. **Migración histórica única (antes de encender `rx-watcher`)**
   - En `rx-watcher/`, configurar `PACS_BACKEND_URL` en `.env` y ejecutar primero en modo simulación:
     ```powershell
     npm install
     npm run build
     npm run import-history -- --dir "RUTA_CARPETA_COMPARTIDA" --dry-run
     npm run import-history -- --dir "RUTA_CARPETA_COMPARTIDA"
     ```
   - Esto agrupa los estudios por `<Médico>/<Paciente>/<Fecha modificación>` conservando fecha y médico remitente.

4. **Activar `rx-watcher` en la laptop de Rayos X**
   - Verificar `WATCH_DIR="C:\Users\RX ODONTOLOGIA\Documents\New IDA"` y `IGNORE_EXISTING_ON_FIRST_RUN="true"` en `rx-watcher/.env`.
   - Iniciar bajo PM2 (`pm2 start ecosystem.config.cjs`, `pm2 save`) y copiar `iniciar-rx-watcher.bat` a `shell:startup`.
