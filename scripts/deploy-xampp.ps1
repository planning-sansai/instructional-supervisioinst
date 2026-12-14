param(
    [string]$XamppRoot = 'C:\xampp8.2',
    [switch]$InitializeDatabase
)

$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$xamppRootPath = (Resolve-Path -LiteralPath $XamppRoot).Path
$htdocsRoot = (Resolve-Path -LiteralPath (Join-Path $xamppRootPath 'htdocs')).Path
$frontendTarget = Join-Path $htdocsRoot 'instructional-supervision'
$apiTarget = Join-Path $frontendTarget 'api'
$privateTarget = Join-Path $xamppRootPath 'src\instructional-supervision-api'
$envTarget = Join-Path $privateTarget '.env'

if (-not $frontendTarget.StartsWith($htdocsRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw 'Resolved deployment path is outside XAMPP htdocs.'
}
if (-not $privateTarget.StartsWith($xamppRootPath, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw 'Resolved private API path is outside the selected XAMPP installation.'
}

$nodeVersionText = (& node --version).TrimStart('v')
$nodeVersion = [version]$nodeVersionText
if ($nodeVersion -lt [version]'22.22.3') {
    throw "Node.js $nodeVersionText is too old. Run 'nvm use 24.22.1' first."
}
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
    throw "pnpm is unavailable. Install pnpm 11.25.0 for the active Node.js version."
}

Push-Location $projectRoot
try {
    & pnpm exec ng build --configuration production --base-href /instructional-supervision/
    if ($LASTEXITCODE -ne 0) { throw 'Angular production build failed.' }
} finally {
    Pop-Location
}

$browserOutput = Join-Path $projectRoot 'dist\instructional-supervision\browser'
if (-not (Test-Path -LiteralPath $browserOutput)) {
    throw 'Angular browser output was not found.'
}

New-Item -ItemType Directory -Force -Path $frontendTarget, $apiTarget, $privateTarget | Out-Null
Get-ChildItem -LiteralPath $browserOutput -Force | Copy-Item -Destination $frontendTarget -Recurse -Force
Copy-Item -LiteralPath (Join-Path $projectRoot 'public\.htaccess') -Destination (Join-Path $frontendTarget '.htaccess') -Force
Get-ChildItem -LiteralPath (Join-Path $projectRoot 'backend\public') -Force | Copy-Item -Destination $apiTarget -Recurse -Force
Get-ChildItem -LiteralPath (Join-Path $projectRoot 'backend\src') -Force | Copy-Item -Destination $privateTarget -Recurse -Force
New-Item -ItemType Directory -Force -Path (Join-Path $privateTarget 'bin'), (Join-Path $privateTarget 'database\migrations'), (Join-Path $privateTarget 'storage\logs') | Out-Null
Copy-Item -LiteralPath (Join-Path $projectRoot 'backend\bin\setup-database.php') -Destination (Join-Path $privateTarget 'bin\setup-database.php') -Force
Copy-Item -LiteralPath (Join-Path $projectRoot 'database\migrations\001_initial_schema.sql') -Destination (Join-Path $privateTarget 'database\migrations\001_initial_schema.sql') -Force

if (-not (Test-Path -LiteralPath $envTarget)) {
    function New-HexSecret([int]$ByteCount) {
        $bytes = [byte[]]::new($ByteCount)
        [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
        return [Convert]::ToHexString($bytes).ToLowerInvariant()
    }
    $databasePassword = New-HexSecret 24
    $storagePath = (Join-Path $privateTarget 'storage').Replace('\', '/')
    $environment = @"
APP_ENV=development
APP_DEBUG=false
APP_URL=http://localhost/instructional-supervision
APP_STORAGE_PATH=$storagePath
SESSION_NAME=oiss_session
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=instructional_supervision
DB_USERNAME=oiss_app
DB_PASSWORD=$databasePassword
DB_ADMIN_USERNAME=root
DB_ADMIN_PASSWORD=
INITIAL_ACCOUNT_PASSWORD=12345678
"@
    Set-Content -LiteralPath $envTarget -Value $environment -Encoding UTF8NoBOM
}

if ($InitializeDatabase) {
    $php = Join-Path $xamppRootPath 'php\php.exe'
    & $php (Join-Path $privateTarget 'bin\setup-database.php') "--env=$envTarget"
    if ($LASTEXITCODE -ne 0) { throw 'Database initialization failed.' }
}

Write-Host 'Deployment completed.' -ForegroundColor Green
Write-Host 'Web: http://localhost/instructional-supervision/'
Write-Host 'API health: http://localhost/instructional-supervision/api/health'
Write-Host "Private configuration: $envTarget"
