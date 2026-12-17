<#
  Descarga el audio de las alabanzas definidas en
  src/main/resources/static/musica/canciones.json (campo "youtube")
  y lo guarda en  <MediaDir>/<id>/original.mp3

  Requisitos (se buscan en -ToolsDir o en el PATH):
    - yt-dlp.exe   https://github.com/yt-dlp/yt-dlp/releases
    - ffmpeg.exe   https://www.gyan.dev/ffmpeg/builds/
    - node.exe     (runtime JS que yt-dlp necesita para YouTube)

  Uso:
    powershell -ExecutionPolicy Bypass -File tools\musica\descargar-audios.ps1
    powershell -ExecutionPolicy Bypass -File tools\musica\descargar-audios.ps1 -Solo digno,quien-mas -Forzar
#>
param(
  [string]$ToolsDir = "$env:USERPROFILE\tools\musica",
  [string]$MediaDir = (Join-Path $PSScriptRoot "..\..\musica-media"),
  [string[]]$Solo = @(),
  [switch]$Forzar
)
$ErrorActionPreference = "Stop"
# Con "powershell -File", "-Solo a,b" llega como un solo texto: se separa por comas.
$Solo = @($Solo | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$catalogo = Join-Path $root "src\main\resources\static\musica\canciones.json"
$canciones = (Get-Content -LiteralPath $catalogo -Raw -Encoding UTF8 | ConvertFrom-Json).canciones

function Find-Tool($name) {
  $local = Join-Path $ToolsDir $name
  if (Test-Path $local) { return $local }
  $cmd = Get-Command $name -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  throw "No se encontró $name. Descárgalo en $ToolsDir o agrégalo al PATH."
}
$ytdlp = Find-Tool "yt-dlp.exe"
$ffmpeg = Find-Tool "ffmpeg.exe"
$node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source

New-Item -ItemType Directory -Force -Path $MediaDir | Out-Null
foreach ($c in $canciones) {
  if ($Solo.Count -gt 0 -and $Solo -notcontains $c.id) { continue }
  if (-not $c.youtube) { Write-Host "[$($c.id)] sin link de YouTube, se omite"; continue }
  $dir = Join-Path $MediaDir $c.id
  $out = Join-Path $dir "original.mp3"
  if ((Test-Path $out) -and -not $Forzar) { Write-Host "[$($c.id)] ya existe"; continue }
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  Write-Host "[$($c.id)] descargando $($c.youtube)"
  $ytArgs = @("--no-playlist", "-f", "bestaudio", "-x", "--audio-format", "mp3", "--audio-quality", "0",
            "--ffmpeg-location", (Split-Path $ffmpeg), "-o", (Join-Path $dir "original.%(ext)s"), "--force-overwrites")
  if ($node) { $ytArgs += @("--js-runtimes", "node:$node") }
  $prev = $ErrorActionPreference; $ErrorActionPreference = "Continue"
  & $ytdlp @ytArgs $c.youtube 2>&1 | ForEach-Object { "$_" } | Where-Object { $_ -notmatch 'WARNING' } | Out-Host
  $ErrorActionPreference = $prev
}
Write-Host "Listo. Ejecuta tools\musica\separar-instrumentos.ps1 (con -Solo y -Forzar si cambiaste un audio) para regenerar pistas y manifest."

