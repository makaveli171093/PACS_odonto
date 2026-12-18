param(
  [string]$ConfigPath = (Join-Path $PSScriptRoot "watcher.env.conf")
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $ConfigPath)) {
  $fallback = Join-Path $PSScriptRoot "watcher.env.conf.example"
  if (Test-Path $fallback) {
    Write-Host "No existe watcher.env.conf; usando valores por defecto de watcher.env.conf.example" -ForegroundColor Yellow
    $ConfigPath = $fallback
  } else {
    throw "No se encontro $ConfigPath"
  }
}

$cfg = @{}
Get-Content $ConfigPath | ForEach-Object {
  $line = $_.Trim()
  if ($line -and -not $line.StartsWith("#") -and $line.Contains("=")) {
    $idx = $line.IndexOf("=")
    $k = $line.Substring(0, $idx).Trim()
    $v = $line.Substring($idx + 1).Trim().Trim('"')
    $cfg[$k] = $v
  }
}

$watchDir = if ($cfg["WATCH_DIR"]) { $cfg["WATCH_DIR"] } else { "C:\Users\RX ODONTOLOGIA\Documents\New IDA" }
$backendUrl = if ($cfg["PACS_BACKEND_URL"]) { $cfg["PACS_BACKEND_URL"] } else { "http://192.168.207.19" }
$targetDir = if ($cfg["TARGET_DIR"]) { $cfg["TARGET_DIR"] } else { "C:\rx-watcher" }
$ignoreExisting = if ($cfg["IGNORE_EXISTING_ON_FIRST_RUN"]) { $cfg["IGNORE_EXISTING_ON_FIRST_RUN"] } else { "true" }

Write-Host "=== [1/5] Verificando Node.js LTS ===" -ForegroundColor Cyan
$needNode = $true
if (Get-Command node -ErrorAction SilentlyContinue) {
  $ver = (node -v) -replace '^v(\d+)\..*', '$1'
  if ([int]$ver -ge 18) { $needNode = $false }
}

if ($needNode) {
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    throw "Node.js 18+ no esta instalado y winget no esta disponible. Instala Node.js LTS manualmente desde https://nodejs.org"
  }
  Write-Host "Instalando OpenJS.NodeJS.LTS de forma desatendida..."
  winget install -e --id OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}

Write-Host "=== [2/5] Copiando rx-watcher a $targetDir ===" -ForegroundColor Cyan
$sourceWatcher = Resolve-Path (Join-Path $PSScriptRoot "..\..\rx-watcher") -ErrorAction SilentlyContinue
if (-not $sourceWatcher) {
  $sourceWatcher = Resolve-Path (Join-Path $PSScriptRoot "rx-watcher") -ErrorAction SilentlyContinue
}
if (-not $sourceWatcher) {
  throw "No se encontro la carpeta rx-watcher junto a este instalador."
}

New-Item -ItemType Directory -Force -Path $targetDir | Out-Null
$itemsToCopy = @("src", "package.json", "package-lock.json", "tsconfig.json", "ecosystem.config.cjs", "iniciar-rx-watcher.bat", ".env.example", "README.md")
foreach ($item in $itemsToCopy) {
  $srcPath = Join-Path $sourceWatcher $item
  if (Test-Path $srcPath) {
    Copy-Item -Path $srcPath -Destination $targetDir -Recurse -Force
  }
}

Write-Host "=== [3/5] Generando .env ===" -ForegroundColor Cyan
$escapedWatch = $watchDir.Replace("\", "\\")
@"
WATCH_DIR="$escapedWatch"
PACS_BACKEND_URL="$backendUrl"
STATE_FILE="./data/processed-files.json"
LOG_DIR="./logs"
IGNORE_EXISTING_ON_FIRST_RUN="$ignoreExisting"
STABILITY_THRESHOLD_MS=1500
POLL_INTERVAL_MS=200
RETRY_MAX_ATTEMPTS=5
RETRY_BASE_MS=2000
RESCAN_INTERVAL_MS=60000
"@ | Set-Content -Path (Join-Path $targetDir ".env") -Encoding UTF8

Write-Host "=== [4/5] Instalando dependencias, compilando y levantando PM2 ===" -ForegroundColor Cyan
Push-Location $targetDir
try {
  npm ci
  if ($LASTEXITCODE -ne 0) { throw "Error en npm ci" }
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "Error en npm run build" }

  if (-not (Get-Command pm2 -ErrorAction SilentlyContinue)) {
    npm install -g pm2
    if ($LASTEXITCODE -ne 0) { throw "Error instalando pm2 global" }
  }

  cmd /c "pm2 delete rx-watcher >nul 2>&1"
  pm2 start ecosystem.config.cjs
  if ($LASTEXITCODE -ne 0) { throw "Error iniciando pm2" }
  pm2 save
} finally {
  Pop-Location
}

Write-Host "=== [5/5] Configurando arranque automatico en Windows ===" -ForegroundColor Cyan
$startupDir = [Environment]::GetFolderPath("Startup")
$shortcutPath = Join-Path $startupDir "RX-Watcher.lnk"
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = Join-Path $targetDir "iniciar-rx-watcher.bat"
$shortcut.WorkingDirectory = $targetDir
$shortcut.WindowStyle = 7
$shortcut.Save()

Write-Host ""
Write-Host "INSTALACION DE RX-WATCHER COMPLETADA" -ForegroundColor Green
Write-Host " - Carpeta vigilada: $watchDir"
Write-Host " - Servidor PACS:    $backendUrl"
Write-Host " - Acceso directo:   $shortcutPath"
