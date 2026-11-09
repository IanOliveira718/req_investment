# Desliga o ambiente de desenvolvimento inteiro (Windows): web, API, worker e Postgres embutido.
# Uso: pnpm stop
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$APP_PORTS = @(3000, 4200)
$DB_PORT = 5433
$databaseDir = Join-Path $root 'tmp/pgdata'

# Aplicações do projeto: scripts pnpm (via 'pnpm start' ou terminal), Nx serve e builds rodando de dist/.
$appPatterns = @(
  'pnpm(\.cjs)?"?\s+dev:(api|worker|web)\b',
  'nx(\.js)?"?\s+serve\s+(api|worker|web)\b',
  'dist[\\/]apps[\\/](api|worker)[\\/]main\.js'
)
# O banco é tratado à parte, para parar com pg_ctl em vez de derrubar o processo.
$dbPattern = 'tools[\\/]dev-db\.mjs|pnpm(\.cjs)?"?\s+db:start\b'

function Stop-Tree([int]$processId, [string]$label) {
  # /T derruba também os filhos (Nx -> executor -> node da aplicação).
  taskkill /PID $processId /T /F 2>&1 | Out-Null
  Write-Host "  [ok] encerrado: $label (PID $processId)"
}

Write-Host 'Desligando o sistema...'

# 1. Aplicações: primeiro pelos padrões de linha de comando, depois quem sobrar nas portas.
Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='cmd.exe'" |
  Where-Object {
    $commandLine = $_.CommandLine
    $commandLine -and ($commandLine -notmatch $dbPattern) -and ($appPatterns | Where-Object { $commandLine -match $_ })
  } |
  ForEach-Object {
    # Um pai já encerrado com /T pode ter levado este processo junto.
    if (Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue) {
      $label = ($_.CommandLine -replace '\s+', ' ').Trim()
      if ($label.Length -gt 80) { $label = $label.Substring(0, 80) + '...' }
      Stop-Tree $_.ProcessId $label
    }
  }

foreach ($port in $APP_PORTS) {
  Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
    ForEach-Object { Stop-Tree $_.OwningProcess "processo na porta $port" }
}

# 2. Postgres: parada limpa com pg_ctl (evita recuperação de crash no próximo start).
$pgCtl = Get-ChildItem -Path (Join-Path $root 'node_modules/.pnpm') -Filter 'pg_ctl.exe' -Recurse -ErrorAction SilentlyContinue |
  Select-Object -First 1
if ($pgCtl -and (Test-Path (Join-Path $databaseDir 'postmaster.pid'))) {
  & $pgCtl.FullName stop -D $databaseDir -m fast 2>&1 | Out-Null
  Write-Host '  [ok] Postgres parado (pg_ctl)'
}

# O processo node do dev-db fica ocioso após o Postgres parar; encerra-o também.
Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='cmd.exe'" |
  Where-Object { $_.CommandLine -match $dbPattern } |
  ForEach-Object {
    if (Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue) { Stop-Tree $_.ProcessId 'dev-db' }
  }

# Último recurso: se a porta do banco continuar ocupada, derruba o processo dono.
Get-NetTCPConnection -LocalPort $DB_PORT -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Tree $_.OwningProcess "processo na porta $DB_PORT" }

Write-Host ''
Write-Host 'Sistema desligado.' -ForegroundColor Green
