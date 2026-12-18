# Despliegue unificado con Docker Compose (servidores modernos)

```bash
cd deploy/docker
cp .env.example .env
# Edita .env con tus claves reales
docker compose -f docker-compose.prod.yml --env-file .env up -d --build
```

Levanta PostgreSQL 16, Orthanc + Stone Web Viewer (`8042` / `4242`), `pacs-backend` (aplicando migraciones Prisma automáticamente) y Nginx sirviendo `/PACS` y `/RX` en el puerto `80`.
