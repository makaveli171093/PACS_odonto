# Despliegue desatendido — RX Dental PACS

Esta carpeta contiene instaladores automatizados para desplegar el sistema completo sin configuración manual paso a paso:

1. **[ubuntu/](ubuntu/)** — Instalador y actualizador desatendido para **Ubuntu Server (24.04 / 26.04)**, optimizado incluso para equipos limitados (Core 2 Duo + 2 GB RAM):
   * `server.env.conf.example` → copiar a `server.env.conf` con tus contraseñas, dominio e IP.
   * `install-server.sh` → instala Swap, UFW, PostgreSQL, Node.js 22, Docker + Orthanc + Stone Web Viewer, Nginx, compila backend/frontend, aplica migraciones, crea el servicio `systemd` y configura respaldo nocturno.
   * `update-server.sh` → actualiza código desde GitHub, migra BD, recompila y reinicia servicios.

2. **[windows/](windows/)** — Instalador desatendido para la **laptop de Rayos X (Windows)**:
   * `watcher.env.conf.example` → copiar a `watcher.env.conf` con la URL del servidor (`http://192.168.207.19` o `http://rxarce.cpslp.org.bo`).
   * `instalar-watcher.bat` / `install-watcher.ps1` → instala Node.js LTS si falta (`winget`), copia `rx-watcher` a `C:\rx-watcher`, genera `.env`, compila, levanta PM2 y crea el acceso directo en `shell:startup`.

3. **[docker/](docker/)** — Stack opcional en **Docker Compose** (`docker-compose.prod.yml`) para servidores modernos que prefieran levantar todo en contenedores con un solo comando.
