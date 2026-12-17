# rx-watcher

Agente automático en Node.js + TypeScript para la laptop de Rayos X (New IDA) y herramienta de migración histórica hacia `pacs-backend` / Orthanc.

## 1. Instalación
```powershell
npm install
copy .env.example .env
# Editar WATCH_DIR y PACS_BACKEND_URL en .env
npm run build
```

## 2. Migración única de carpeta histórica (antes de encender el watcher)
Estructura esperada: `<CARPETA>\<Nombre del Medico>\<Nombre del Paciente>\<placas>.tif`.

Primero previsualiza sin subir nada (`--dry-run`):
```powershell
npm run import-history -- --dir "D:\CarpetaCompartidaHistorica" --dry-run
```

Luego ejecuta la importación real agrupada (conservando fecha de modificación de los archivos):
```powershell
npm run import-history -- --dir "D:\CarpetaCompartidaHistorica"
```

## 3. Arranque permanente en segundo plano con PM2 (modo no destructivo)
`rx-watcher` vigila `WATCH_DIR` (`C:\Users\RX ODONTOLOGIA\Documents\New IDA`) sin mover ni borrar los `.tif` originales de New IDA. Con `IGNORE_EXISTING_ON_FIRST_RUN=true`, en su primer arranque registra los archivos antiguos existentes para no repetir la bandeja y sube únicamente las placas nuevas.

```powershell
npm install -g pm2
pm2 start ecosystem.config.cjs
pm2 save
```

Para arranque automático al iniciar Windows: copiar `iniciar-rx-watcher.bat` (o un acceso directo al mismo) dentro de `shell:startup`.
