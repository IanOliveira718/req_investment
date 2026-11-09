# Liga o ambiente de desenvolvimento inteiro em segundo plano (Windows):
# Postgres embutido -> migrations pendentes -> API -> worker -> web.
# Uso: pnpm start   |   Logs: tmp/logs/*.log   |   Para desligar: pnpm stop
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$logDir = Join-Path $root 'tmp/logs'
New-Item -ItemType Directory -Force $logDir | Out-Null

$DB_PORT = 5433
$API_PORT = 3000
$WEB_PORT = 4200
$DB_TIMEOUT_SECONDS = 60
# A primeira compilação da API e do Angular pode demorar alguns minutos.
$APP_TIMEOUT_SECONDS = 300

function Test-PortListening([int]$port) {
  return [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

function Wait-Port([int]$port, [string]$name, [int]$timeoutSeconds, [string]$logFile) {
  $deadline = (Get-Date).AddSeconds($timeoutSeconds)
  while (-not (Test-PortListening $port)) {
    if ((Get-Date) -gt $deadline) {
      throw "$name nao respondeu na porta $port em $timeoutSeconds s. Veja o log: $logFile"
    }
    Start-Sleep -Seconds 2
  }
  Write-Host "  [ok] $name na porta $port"
}

function Start-Background([string]$name, [string]$pnpmScript) {
  $logFile = Join-Path $logDir "$name.log"
  # cmd /c permite redirecionar stdout e stderr para o mesmo arquivo; a janela fica oculta.
  Start-Process -FilePath 'cmd.exe' `
    -ArgumentList '/c', "pnpm $pnpmScript > `"$logFile`" 2>&1" `
    -WorkingDirectory $root -WindowStyle Hidden | Out-Null
  Write-Host "  [..] $name iniciando (log: tmp/logs/$name.log)"
  return $logFile
}

$busyPorts = @($DB_PORT, $API_PORT, $WEB_PORT) | Where-Object { Test-PortListening $_ }
if ($busyPorts) {
  Write-Host "Portas ja em uso: $($busyPorts -join ', '). Rode 'pnpm stop' antes de ligar de novo." -ForegroundColor Yellow
  exit 1
}

# Sem a TUI do Nx a saida vai em texto simples para os arquivos de log.
$env:NX_TUI = 'false'

Write-Host 'Ligando o sistema...'
$dbLog = Start-Background 'db' 'db:start'
Wait-Port $DB_PORT 'Postgres' $DB_TIMEOUT_SECONDS $dbLog

Write-Host '  [..] aplicando migrations pendentes'
# Redireciona dentro do cmd: no PowerShell 5.1, qualquer linha no stderr de um executável (ex.: o aviso
# de depreciação do Prisma) vira erro e, com ErrorActionPreference=Stop, interromperia o script.
$migrateLog = Join-Path $logDir 'migrate.log'
cmd.exe /c "pnpm prisma migrate deploy > `"$migrateLog`" 2>&1"
if ($LASTEXITCODE -ne 0) {
  throw "Falha ao aplicar migrations. Veja o log: tmp/logs/migrate.log (o Postgres continua ligado; use 'pnpm stop')"
}
Write-Host '  [ok] migrations em dia'

$apiLog = Start-Background 'api' 'dev:api'
Start-Background 'worker' 'dev:worker' | Out-Null
$webLog = Start-Background 'web' 'dev:web'

Wait-Port $API_PORT 'API' $APP_TIMEOUT_SECONDS $apiLog
Wait-Port $WEB_PORT 'Web' $APP_TIMEOUT_SECONDS $webLog

Write-Host ''
Write-Host "Sistema ligado: http://localhost:$WEB_PORT" -ForegroundColor Green
Write-Host 'Para desligar: pnpm stop'
