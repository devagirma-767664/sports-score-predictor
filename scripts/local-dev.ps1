param(
  [ValidateSet('start', 'supervise', 'status', 'stop')]
  [string]$Mode = 'start'
)

$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent $PSScriptRoot
$runtimeDirectory = Join-Path $workspace '.runtime\local-dev'
$logsDirectory = Join-Path $runtimeDirectory 'logs'
$dataDirectory = Join-Path $workspace '.runtime-postgres-dev'
$storageDirectory = Join-Path $workspace 'storage\public'
$supervisorPidFile = Join-Path $runtimeDirectory 'supervisor.pid'
$databaseUrl = 'postgresql://postgres@127.0.0.1:55433/kickoff_dev'
$frontendUrl = 'http://127.0.0.1:5174/'
$apiHealthUrl = 'http://127.0.0.1:4000/api/v1/health'

function Ensure-Directories {
  New-Item -ItemType Directory -Force -Path $runtimeDirectory, $logsDirectory, $storageDirectory | Out-Null
}

function Read-LiveProcess([string]$pidFile) {
  if (-not (Test-Path -LiteralPath $pidFile)) { return $null }
  $storedPid = Get-Content -LiteralPath $pidFile -TotalCount 1 -ErrorAction SilentlyContinue
  if ($storedPid -notmatch '^\d+$') { return $null }
  return Get-Process -Id ([int]$storedPid) -ErrorAction SilentlyContinue
}

function Test-Url([string]$url) {
  try {
    $response = Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 3
    return $response.StatusCode -ge 200 -and $response.StatusCode -lt 400
  } catch {
    return $false
  }
}

function Find-PostgresBin {
  $candidates = Get-ChildItem -Path 'C:\Program Files\PostgreSQL' -Directory -ErrorAction SilentlyContinue |
    Sort-Object { [int]$_.Name } -Descending |
    ForEach-Object { Join-Path $_.FullName 'bin' }
  $selected = $candidates | Where-Object { Test-Path -LiteralPath (Join-Path $_ 'pg_ctl.exe') } | Select-Object -First 1
  if (-not $selected) { throw 'PostgreSQL is not installed under C:\Program Files\PostgreSQL.' }
  return $selected
}

function Test-Postgres([string]$pgBin) {
  & (Join-Path $pgBin 'pg_isready.exe') -h 127.0.0.1 -p 55433 -U postgres -d postgres -q
  return $LASTEXITCODE -eq 0
}

function Ensure-Postgres {
  $pgBin = Find-PostgresBin
  if (Test-Postgres $pgBin) { return $pgBin }

  if (-not (Test-Path -LiteralPath (Join-Path $dataDirectory 'PG_VERSION'))) {
    New-Item -ItemType Directory -Force -Path $dataDirectory | Out-Null
    & (Join-Path $pgBin 'initdb.exe') -D $dataDirectory -U postgres --auth=trust --encoding=UTF8
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL data initialization failed.' }
  }

  $postmasterPidFile = Join-Path $dataDirectory 'postmaster.pid'
  if (Test-Path -LiteralPath $postmasterPidFile) {
    $postmasterPid = Get-Content -LiteralPath $postmasterPidFile -TotalCount 1 -ErrorAction SilentlyContinue
    $postmaster = if ($postmasterPid -match '^\d+$') { Get-Process -Id ([int]$postmasterPid) -ErrorAction SilentlyContinue } else { $null }
    if (-not $postmaster) { Remove-Item -LiteralPath $postmasterPidFile -Force }
  }

  $postgresLog = Join-Path $logsDirectory 'postgres.log'
  $pgCtlArguments = "start -s -D `"$dataDirectory`" -l `"$postgresLog`" -o `"-p 55433 -h 127.0.0.1`" -w -t 30"
  $pgCtl = Start-Process -FilePath (Join-Path $pgBin 'pg_ctl.exe') -ArgumentList $pgCtlArguments -WindowStyle Hidden -PassThru
  $pgCtlFinished = $pgCtl.WaitForExit(35000)
  if (-not $pgCtlFinished) {
    Stop-Process -Id $pgCtl.Id -Force -ErrorAction SilentlyContinue
    throw 'PostgreSQL startup timed out.'
  }
  if ($pgCtl.ExitCode -ne 0 -or -not (Test-Postgres $pgBin)) { throw 'PostgreSQL did not become ready on port 55433.' }
  return $pgBin
}

function Ensure-Database([string]$pgBin) {
  $databaseExists = & (Join-Path $pgBin 'psql.exe') -h 127.0.0.1 -p 55433 -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'kickoff_dev'"
  if (($databaseExists | Out-String).Trim() -ne '1') {
    & (Join-Path $pgBin 'createdb.exe') -h 127.0.0.1 -p 55433 -U postgres kickoff_dev
    if ($LASTEXITCODE -ne 0) { throw 'The kickoff_dev database could not be created.' }
  }
}

function Set-LocalEnvironment {
  $env:NODE_ENV = 'development'
  $env:API_PORT = '4000'
  $env:CORS_ORIGIN = 'http://127.0.0.1:5174'
  $env:DATABASE_URL = $databaseUrl
  $env:RATE_LIMIT_KEY_SECRET = 'local-development-rate-limit-key-2026'
  $env:PHONE_HASH_SECRET = 'local-development-phone-hash-secret-2026'
  $env:PHONE_ENCRYPTION_KEY = 'CAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAg='
  $env:SPONSOR_EVENT_SECRET = 'local-development-sponsor-event-secret-2026'
  $env:ASSET_STORAGE_DIRECTORY = $storageDirectory
  $env:PUBLIC_ASSET_BASE_URL = 'http://127.0.0.1:4000/assets'
}

function Invoke-Migrations {
  Push-Location (Join-Path $workspace 'apps\api')
  try {
    & node '..\..\node_modules\tsx\dist\cli.mjs' 'scripts\migrate.ts'
    if ($LASTEXITCODE -ne 0) { throw 'Database migrations failed.' }
  } finally {
    Pop-Location
  }
}

function New-ServiceDefinitions {
  $apiDirectory = Join-Path $workspace 'apps\api'
  $clientDirectory = Join-Path $workspace 'apps\client'
  $definitions = @(
    @{
      Name = 'api'; WorkDir = $apiDirectory
      Arguments = @('..\..\node_modules\tsx\dist\cli.mjs', 'watch', 'src\server.ts')
      HealthUrl = $apiHealthUrl; Process = $null; Failures = 0; LastStarted = [datetime]::MinValue
    },
    @{
      Name = 'client'; WorkDir = $clientDirectory
      Arguments = @('..\..\node_modules\vite\bin\vite.js')
      HealthUrl = $frontendUrl; Process = $null; Failures = 0; LastStarted = [datetime]::MinValue
    },
    @{
      Name = 'banner-worker'; WorkDir = $apiDirectory
      Arguments = @('..\..\node_modules\tsx\dist\cli.mjs', 'src\workers\banner-worker.ts')
      HealthUrl = $null; Process = $null; Failures = 0; LastStarted = [datetime]::MinValue
    },
    @{
      Name = 'sponsor-logo-worker'; WorkDir = $apiDirectory
      Arguments = @('..\..\node_modules\tsx\dist\cli.mjs', 'src\workers\sponsor-logo-worker.ts')
      HealthUrl = $null; Process = $null; Failures = 0; LastStarted = [datetime]::MinValue
    },
    @{
      Name = 'telegram-worker'; WorkDir = $apiDirectory
      Arguments = @('..\..\node_modules\tsx\dist\cli.mjs', 'src\workers\telegram-worker.ts')
      HealthUrl = $null; Process = $null; Failures = 0; LastStarted = [datetime]::MinValue
    }
  )
  return $definitions
}

function Start-ManagedService([hashtable]$service) {
  $pidFile = Join-Path $runtimeDirectory "$($service.Name).pid"
  $existing = Read-LiveProcess $pidFile
  if ($existing) {
    $service.Process = $existing
    $service.LastStarted = [datetime]::UtcNow
    return
  }

  $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
  $stdout = Join-Path $logsDirectory "$($service.Name)-$stamp.out.log"
  $stderr = Join-Path $logsDirectory "$($service.Name)-$stamp.err.log"
  $process = Start-Process -FilePath 'node.exe' -ArgumentList $service.Arguments -WorkingDirectory $service.WorkDir -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
  Set-Content -LiteralPath $pidFile -Value $process.Id -NoNewline
  $service.Process = $process
  $service.Failures = 0
  $service.LastStarted = [datetime]::UtcNow
}

function Stop-PidFileProcess([string]$pidFile) {
  $process = Read-LiveProcess $pidFile
  if ($process) { Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue }
  if (Test-Path -LiteralPath $pidFile) { Remove-Item -LiteralPath $pidFile -Force }
}

function Start-Supervisor {
  Ensure-Directories
  $existing = Read-LiveProcess $supervisorPidFile
  if (-not $existing) {
    if (Test-Path -LiteralPath $supervisorPidFile) { Remove-Item -LiteralPath $supervisorPidFile -Force }
    $stdout = Join-Path $logsDirectory 'supervisor.out.log'
    $stderr = Join-Path $logsDirectory 'supervisor.err.log'
    $arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Mode supervise"
    $process = Start-Process -FilePath 'powershell.exe' -ArgumentList $arguments -WorkingDirectory $workspace -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
    Set-Content -LiteralPath $supervisorPidFile -Value $process.Id -NoNewline
  }

  for ($attempt = 0; $attempt -lt 45; $attempt += 1) {
    if ((Test-Url $frontendUrl) -and (Test-Url $apiHealthUrl)) {
      Write-Host "All Sport is running at $frontendUrl"
      Write-Host "API health: $apiHealthUrl"
      return
    }
    Start-Sleep -Seconds 1
  }

  Write-Error "The stack did not become healthy. Check $logsDirectory"
}

function Run-Supervisor {
  Ensure-Directories
  Set-Content -LiteralPath $supervisorPidFile -Value $PID -NoNewline
  Set-LocalEnvironment
  Write-Host 'Starting PostgreSQL...'
  $pgBin = Ensure-Postgres
  Write-Host 'Checking local database...'
  Ensure-Database $pgBin
  Write-Host 'Applying database migrations...'
  Invoke-Migrations
  Write-Host 'Starting application services...'
  $services = New-ServiceDefinitions
  foreach ($service in $services) { Start-ManagedService $service }
  Write-Host 'All local services are supervised.'

  $postgresCheck = 0
  while ($true) {
    Start-Sleep -Seconds 3
    $postgresCheck += 1
    if ($postgresCheck -ge 5) {
      $postgresCheck = 0
      if (-not (Test-Postgres $pgBin)) {
        $pgBin = Ensure-Postgres
        Ensure-Database $pgBin
        Invoke-Migrations
      }
    }

    foreach ($service in $services) {
      if (-not $service.Process -or $service.Process.HasExited) {
        Start-ManagedService $service
        continue
      }
      if ($service.HealthUrl -and ([datetime]::UtcNow - $service.LastStarted).TotalSeconds -ge 12) {
        if (Test-Url $service.HealthUrl) {
          $service.Failures = 0
        } else {
          $service.Failures += 1
          if ($service.Failures -ge 3) {
            Stop-Process -Id $service.Process.Id -Force -ErrorAction SilentlyContinue
            $service.Process = $null
          }
        }
      }
    }
  }
}

function Show-Status {
  Ensure-Directories
  $supervisor = Read-LiveProcess $supervisorPidFile
  $pgBin = Find-PostgresBin
  Write-Host ('Supervisor: ' + $(if ($supervisor) { "running (PID $($supervisor.Id))" } else { 'stopped' }))
  Write-Host ('PostgreSQL: ' + $(if (Test-Postgres $pgBin) { 'ready' } else { 'stopped' }))
  Write-Host ('API: ' + $(if (Test-Url $apiHealthUrl) { 'healthy' } else { 'unavailable' }))
  Write-Host ('Frontend: ' + $(if (Test-Url $frontendUrl) { 'healthy' } else { 'unavailable' }))
  Write-Host "Logs: $logsDirectory"
}

function Stop-Stack {
  Ensure-Directories
  Stop-PidFileProcess $supervisorPidFile
  foreach ($name in @('api', 'client', 'banner-worker', 'sponsor-logo-worker', 'telegram-worker')) {
    Stop-PidFileProcess (Join-Path $runtimeDirectory "$name.pid")
  }
  $pgBin = Find-PostgresBin
  if (Test-Postgres $pgBin) {
    & (Join-Path $pgBin 'pg_ctl.exe') stop -D $dataDirectory -m fast -w -t 30 | Out-Null
  }
  Write-Host 'All Sport local services are stopped.'
}

switch ($Mode) {
  'start' { Start-Supervisor }
  'supervise' { Run-Supervisor }
  'status' { Show-Status }
  'stop' { Stop-Stack }
}
