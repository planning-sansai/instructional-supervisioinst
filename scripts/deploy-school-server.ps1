param(
    [ValidateSet('Preview', 'Upload')]
    [string]$Mode = 'Preview'
)

$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$browserOutput = Join-Path $projectRoot 'dist\instructional-supervision\browser'
$backendPublic = Join-Path $projectRoot 'backend\public'
$backendSource = Join-Path $projectRoot 'backend\src'
$frontendHtaccess = Join-Path $projectRoot 'public\.htaccess'
$winScp = 'C:\Program Files (x86)\WinSCP\WinSCP.com'
$localPhp = 'C:\xampp8.2\php\php.exe'
$savedSession = 'school-server'
$serverHostKey = 'ssh-ed25519 255 DDhLH0/WI2JpE0ju2U2ICQpWrK7oetvblGujkhwlVqw'
$remoteWeb = '/opt/lampp/htdocs/instructional-supervision'
$remoteApi = '/opt/lampp/src/instructional-supervision-api'
$remoteBackups = '/opt/lampp/instructional-supervision-backups'
$logDirectory = Join-Path $projectRoot 'deploy-logs'

foreach ($requiredPath in @($winScp, $localPhp, $backendPublic, $backendSource, $frontendHtaccess)) {
    if (-not (Test-Path -LiteralPath $requiredPath)) {
        throw "Required deployment path was not found: $requiredPath"
    }
}

Write-Host ''
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '  INSTRUCTIONAL SUPERVISION - SCHOOL SERVER DEPLOYMENT' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host "Mode       : $Mode"
Write-Host "Frontend   : $remoteWeb"
Write-Host "Private API: $remoteApi"
Write-Host ''

if ($Mode -eq 'Upload') {
    Write-Host 'This will build and upload the current source to the school server.' -ForegroundColor Yellow
    Write-Host 'A verified code backup will be created on the server first.' -ForegroundColor Yellow
    Write-Host 'The deployment will NOT overwrite .env, database rows, storage, images or signatures.' -ForegroundColor Yellow
    $confirmation = Read-Host 'Type DEPLOY to continue'
    if ($confirmation -cne 'DEPLOY') {
        Write-Host 'Cancelled. Nothing was uploaded.' -ForegroundColor Yellow
        exit 0
    }
}

Write-Host '[1/3] Checking PHP syntax...' -ForegroundColor Cyan
Get-ChildItem -LiteralPath (Join-Path $projectRoot 'backend') -Recurse -Filter '*.php' | ForEach-Object {
    & $localPhp -l $_.FullName
    if ($LASTEXITCODE -ne 0) { throw "PHP syntax check failed: $($_.FullName)" }
}

Write-Host '[2/3] Building Angular production bundle...' -ForegroundColor Cyan
Push-Location $projectRoot
try {
    & pnpm exec ng build --configuration production --base-href /instructional-supervision/
    if ($LASTEXITCODE -ne 0) { throw "Angular production build failed with exit code $LASTEXITCODE" }
}
finally {
    Pop-Location
}

if (-not (Test-Path -LiteralPath (Join-Path $browserOutput 'index.html'))) {
    throw "Angular browser output was not found: $browserOutput"
}

Write-Host '[3/3] Preparing WinSCP transfer...' -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path $logDirectory | Out-Null
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$winScpScript = Join-Path ([IO.Path]::GetTempPath()) "instructional-supervision-winscp-$timestamp.txt"
$winScpLog = Join-Path $logDirectory "winscp-$($Mode.ToLower())-$timestamp.log"
$remoteBackup = "$remoteBackups/code-before-deploy-$timestamp.tar.gz"
$healthCode = '$r=@file_get_contents("http://127.0.0.1/instructional-supervision/api/health");$j=json_decode($r?:"",true);if(!is_array($j)||($j["status"]??"")!=="ok"||($j["database"]??"")!=="connected"){fwrite(STDERR,"Health check failed\n");exit(2);}echo "HEALTH_OK ".$r.PHP_EOL;'

$commands = @(
    'option batch abort'
    'option confirm off'
    "open `"$savedSession`" -hostkey=`"$serverHostKey`" -rawsettings LocalDirectory=`"$projectRoot`" RemoteDirectory=`"$remoteWeb`""
)

if ($Mode -eq 'Preview') {
    $commands += "synchronize remote `"$browserOutput`" `"$remoteWeb`" -criteria=either -transfer=binary -preview"
    $commands += "synchronize remote `"$backendPublic`" `"$remoteWeb/api`" -criteria=either -transfer=binary -preview"
    $commands += "synchronize remote `"$backendSource`" `"$remoteApi`" -criteria=either -transfer=binary -preview"
}
else {
    $commands += "call mkdir -p `"$remoteBackups`""
    $commands += "call tar -czf `"$remoteBackup`" --exclude=src/instructional-supervision-api/storage -C /opt/lampp htdocs/instructional-supervision src/instructional-supervision-api"
    $commands += "call test -s `"$remoteBackup`""
    $commands += "call echo CODE_BACKUP=$remoteBackup"

    # Upload hashed assets and API first. index.html is uploaded last so it never points at missing bundles.
    $commands += "synchronize remote `"$browserOutput`" `"$remoteWeb`" -criteria=either -transfer=binary -filemask=`"| index.html; .htaccess`""
    $commands += "put `"$frontendHtaccess`" `"$remoteWeb/.htaccess`""
    $commands += "synchronize remote `"$backendPublic`" `"$remoteWeb/api`" -criteria=either -transfer=binary"
    $commands += "synchronize remote `"$backendSource`" `"$remoteApi`" -criteria=either -transfer=binary"
    $commands += "put `"$(Join-Path $browserOutput 'index.html')`" `"$remoteWeb/index.html`""

    $commands += "call /opt/lampp/bin/php -l `"$remoteApi/EvaluationApi.php`""
    $commands += "call test -s `"$remoteWeb/index.html`""
    $commands += "call /opt/lampp/bin/php -r '$healthCode'"
}

$commands += 'exit'

try {
    Set-Content -LiteralPath $winScpScript -Value $commands -Encoding UTF8
    & $winScp "/script=$winScpScript" "/log=$winScpLog" '/loglevel=0' '/nointeractiveinput'
    if ($LASTEXITCODE -ne 0) {
        throw "WinSCP failed with exit code $LASTEXITCODE. See log: $winScpLog"
    }
}
finally {
    Remove-Item -LiteralPath $winScpScript -Force -ErrorAction SilentlyContinue
}

Write-Host ''
if ($Mode -eq 'Preview') {
    Write-Host 'Preview completed. No server files were changed.' -ForegroundColor Green
} else {
    Write-Host 'Deployment completed and the server API health check passed.' -ForegroundColor Green
    Write-Host "Backup: $remoteBackup"
}
Write-Host "Log: $winScpLog"

