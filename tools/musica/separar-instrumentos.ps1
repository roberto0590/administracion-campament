<#
  Separa los instrumentos de cada alabanza (voces, batería, bajo, guitarra, piano, otros)
  con Demucs htdemucs_6s y regenera musica-media/manifest.json.

  La primera vez crea un entorno virtual de Python en <ToolsDir>\demucs-venv e instala
  PyTorch (CPU, o CUDA si se indica -Cuda) y Demucs.

  Uso:
    powershell -ExecutionPolicy Bypass -File tools\musica\separar-instrumentos.ps1
    powershell -ExecutionPolicy Bypass -File tools\musica\separar-instrumentos.ps1 -Solo digno,quien-mas -Forzar
#>
param(
  [string]$ToolsDir = "$env:USERPROFILE\tools\musica",
  [string]$MediaDir = (Join-Path $PSScriptRoot "..\..\musica-media"),
  [string[]]$Solo = @(),
  [switch]$Forzar,
  [switch]$Cuda,
  [int]$Shifts = 1
)
$ErrorActionPreference = "Stop"
# Con "powershell -File", "-Solo a,b" llega como un solo texto: se separa por comas.
$Solo = @($Solo | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$catalogo = Join-Path $root "src\main\resources\static\musica\canciones.json"
$venv = Join-Path $ToolsDir "demucs-venv"
$py = Join-Path $venv "Scripts\python.exe"

$ffmpeg = Join-Path $ToolsDir "ffmpeg.exe"
if (-not (Test-Path $ffmpeg)) { $ffmpeg = (Get-Command ffmpeg -ErrorAction Stop).Source }

if (-not (Test-Path $py)) {
  Write-Host "Creando entorno virtual en $venv ..."
  New-Item -ItemType Directory -Force -Path $ToolsDir | Out-Null
  & py -3 -m venv $venv
  & $py -m pip install --upgrade pip
  $index = if ($Cuda) { "https://download.pytorch.org/whl/cu124" } else { "https://download.pytorch.org/whl/cpu" }
  & $py -m pip install torch torchaudio --index-url $index
  & $py -m pip install demucs numpy
  if ($LASTEXITCODE -ne 0) { throw "No se pudo instalar Demucs" }
}

$argsPy = @((Join-Path $PSScriptRoot "separar_instrumentos.py"), "--media", (Resolve-Path $MediaDir), "--ffmpeg", $ffmpeg,
            "--catalogo", $catalogo, "--shifts", $Shifts)
if ($Solo.Count) { $argsPy += @("--solo", ($Solo -join ",")) }
if ($Forzar) { $argsPy += "--forzar" }
# Los avisos que Python escribe en stderr no deben abortar el script (PowerShell 5.1 los trata como errores).
$ErrorActionPreference = "Continue"
$env:HF_HUB_DISABLE_SYMLINKS_WARNING = "1"
& $py @argsPy
if ($LASTEXITCODE -ne 0) { throw "La separación falló" }

Write-Host "Actualizando manifest.json ..."
$argsNode = @((Join-Path $PSScriptRoot "analizar-tonos.mjs"), "--ffmpeg", $ffmpeg)
if ($Solo.Count) { $argsNode += @("--solo", ($Solo -join ",")) }   # re-analiza el tono de los audios nuevos
& node @argsNode

