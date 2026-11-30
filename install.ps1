param(
  [string]$Version = 'v1.0.6'
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$repo = 'RELYBAL-HUB/RelyCode'
$asset = 'relycode-win-x64.exe'
$url = "https://github.com/$repo/releases/download/$Version/$asset"

$installDir = Join-Path $env:LOCALAPPDATA 'RelyCode'
$target = Join-Path $installDir 'relycode.exe'

Write-Host 'Installing RelyCode...' -ForegroundColor Cyan
Write-Host "Downloading $asset from GitHub Release $Version"

New-Item -ItemType Directory -Force -Path $installDir | Out-Null

$temp = Join-Path $installDir 'relycode.download.exe'
try {
  Invoke-WebRequest -Uri $url -OutFile $temp -UseBasicParsing
  $item = Get-Item $temp
  if ($item.Length -lt 10000000) {
    throw "Downloaded file is too small ($($item.Length) bytes). Check the release asset name."
  }
  Move-Item -Force $temp $target
} finally {
  if (Test-Path $temp) { Remove-Item -Force $temp -ErrorAction SilentlyContinue }
}

# Make `relycode` available in new terminals.
if (-not $env:RELYCODE_NO_PATH) {
  $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  if (-not $userPath) { $userPath = '' }
  $entries = $userPath -split ';' | Where-Object { $_.Trim() }
  if ($entries -notcontains $installDir) {
    $newPath = (@($installDir) + $entries) -join ';'
    [Environment]::SetEnvironmentVariable('Path', $newPath, 'User')
  }
  $env:Path = "$installDir;$env:Path"
}

Write-Host ''
Write-Host 'RelyCode installed.' -ForegroundColor Green
Write-Host "Location: $target"
Write-Host 'Open a new terminal, go to any project folder, and run: relycode'
Write-Host 'No account, no telemetry. Everything stays on this machine.'
