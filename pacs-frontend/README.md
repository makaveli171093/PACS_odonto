# pacs-frontend

Interfaz clínica web en React + Vite + TypeScript para:
- Revisar y retocar radiografías recibidas desde New IDA (recorte, brillo, contraste, rotación, invertir y escala).
- Calcular automáticamente la matrícula (`YYYY[MM o MM+50]DD[P][M][N]`) y agrupar múltiples placas de una misma visita antes de enviar a Orthanc.
- Consultar estudios (incluidos históricos) y visualizarlos en **Stone Web Viewer incrustado** sin salir de la aplicación.

## Instalación y ejecución
```powershell
npm install
copy .env.example .env
npm run dev
```

Para producción (servido en el mismo servidor o separado):
```powershell
npm run build
npm run preview
```
Si se despliega en otro servidor distinto a `pacs-backend`, configura `VITE_API_BASE_URL` en `.env` apuntando a la URL de `pacs-backend` (ej. `http://192.168.207.19:3001`).
