<#
.SYNOPSIS
  Publica Campamento 2026 en AWS Lightsail desde PowerShell:
  1) Verifica que todas las alabanzas tengan audio, 6 pistas y hojas de acordes.
  2) Sube SOLO los archivos de musica-media que cambiaron (compara MD5 con el servidor).
  3) Compila el JAR con JDK 17 + Maven.
  4) Sube el JAR, respalda el anterior, reinicia el servicio y espera el health check
     (si falla, restaura automáticamente el JAR anterior).
  5) Comprueba la página de músicos desde Internet.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File lightsail\publicar.ps1
.EXAMPLE
  # Solo la música (sin recompilar ni reiniciar)
  powershell -ExecutionPolicy Bypass -File lightsail\publicar.ps1 -SinApp
.EXAMPLE
  # Solo la aplicación
  powershell -ExecutionPolicy Bypass -File lightsail\publicar.ps1 -SinMusica
.EXAMPLE
  # Ver qué se subiría, sin cambiar nada en el servidor
  powershell -ExecutionPolicy Bypass -File lightsail\publicar.ps1 -Simular
#>
param(
  [string]$Servidor = "3.220.167.192",
  [string]$Usuario = "ec2-user",
  [string]$Llave = "$env:USERPROFILE\.ssh\LightsailDefaultKey-us-east-1.pem",
  [string]$UrlPublica = "https://campamento-fdl.duckdns.org",
  [string]$AppDir = "/opt/campamento",
  [string]$JavaHome = "",
  [string]$Maven = "",
  [switch]$SinMusica,
  [switch]$SinApp,
  [switch]$Simular,
  [switch]$SinRollback
)

$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch { }
$raiz = Resolve-Path (Join-Path $PSScriptRoot "..")
$media = Join-Path $raiz "musica-media"
$destino = "$Usuario@$Servidor"
$sshOpts = @("-i", $Llave, "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=15")
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Paso($n, $t) { Write-Host ""; Write-Host "=== [$n] $t ===" -ForegroundColor Cyan }
function Ok($t) { Write-Host "  OK  $t" -ForegroundColor Green }
function Aviso($t) { Write-Host "  !!  $t" -ForegroundColor Yellow }
function Falla($t) { Write-Host "  XX  $t" -ForegroundColor Red; exit 1 }

# Ejecuta un programa externo sin que PowerShell 5.1 trate su stderr como error.
function Ejecutar([string]$exe, [string[]]$argumentos) {
  $prev = $ErrorActionPreference; $ErrorActionPreference = "Continue"
  try {
    $salida = & $exe @argumentos 2>&1 | ForEach-Object { "$_" }
    return [pscustomobject]@{ Codigo = $LASTEXITCODE; Salida = $salida }
  } finally { $ErrorActionPreference = $prev }
}
function Remoto([string]$comando) { Ejecutar "ssh" ($sshOpts + @($destino, $comando)) }
function Subir([string]$local, [string]$remoto) {
  $r = Ejecutar "scp" ($sshOpts + @($local, "${destino}:$remoto"))
  if ($r.Codigo -ne 0) { $r.Salida | Out-Host; Falla "No se pudo subir $local" }
}
# Sube un script bash (con saltos de línea LF) y lo ejecuta en el servidor.
function ScriptRemoto([string]$nombre, [string]$contenido) {
  $tmp = Join-Path $env:TEMP $nombre
  [IO.File]::WriteAllText($tmp, ($contenido -replace "`r", ""), $utf8)
  Subir $tmp "/tmp/$nombre"
  Remove-Item $tmp -Force
  $r = Remoto "bash /tmp/$nombre; c=`$?; rm -f /tmp/$nombre; exit `$c"
  $r.Salida | ForEach-Object { Write-Host "  | $_" }
  return $r.Codigo
}

# ───────────────────────── 0. Requisitos ─────────────────────────
Paso 0 "Requisitos"
if (-not (Test-Path $Llave)) { Falla "No existe la llave SSH: $Llave" }
foreach ($c in "ssh", "scp", "tar", "node") {
  if (-not (Get-Command $c -ErrorAction SilentlyContinue)) { Falla "No se encontró '$c' en el PATH" }
}
$r = Remoto "echo conectado; df -h $AppDir | tail -1"
if ($r.Codigo -ne 0) { $r.Salida | Out-Host; Falla "No hay conexión SSH con $destino" }
Ok "SSH a $destino ($(($r.Salida | Select-Object -Last 1) -replace '\s+', ' '))"

# ───────────────────────── 1. Música ─────────────────────────
if (-not $SinMusica) {
  Paso 1 "Verificar alabanzas (audio + 6 pistas + hojas de acordes)"
  $r = Ejecutar "node" @((Join-Path $raiz "tools\musica\estado-media.mjs"))
  $r.Salida | ForEach-Object { Write-Host "  $_" }
  if ($r.Codigo -ne 0) { Falla "Hay alabanzas incompletas. Ejecuta descargar-audios.ps1 / separar-instrumentos.ps1 antes de publicar." }
  $r = Ejecutar "node" @((Join-Path $raiz "tools\musica\validar-acordes.mjs"))
  $r.Salida | ForEach-Object { Write-Host "  $_" }
  if ($r.Codigo -ne 0) { Falla "Hay acordes fuera de la tonalidad de su canción (revisa canciones.json)." }

  Paso 2 "Comparar musica-media con el servidor"
  Write-Host "  Calculando huellas locales..."
  $locales = @{}
  Get-ChildItem $media -Recurse -File | Where-Object { $_.Extension -notin ".tmp", ".webm", ".part" } | ForEach-Object {
    $rel = $_.FullName.Substring($media.Length + 1) -replace '\\', '/'
    $locales[$rel] = @{ Hash = (Get-FileHash $_.FullName -Algorithm MD5).Hash.ToLower(); Tam = $_.Length }
  }
  Write-Host "  Consultando el servidor..."
  $r = Remoto "cd $AppDir/musica-media 2>/dev/null && find . -type f -exec md5sum {} + || true"
  $remotos = @{}
  foreach ($l in $r.Salida) {
    if ($l -match '^([0-9a-f]{32})\s+\./(.+)$') { $remotos[$Matches[2]] = $Matches[1] }
  }
  $cambios = @($locales.Keys | Where-Object { $remotos[$_] -ne $locales[$_].Hash } | Sort-Object)
  $sobrantes = @($remotos.Keys | Where-Object { -not $locales.ContainsKey($_) } | Sort-Object)
  $mb = [math]::Round((($cambios | ForEach-Object { $locales[$_].Tam }) | Measure-Object -Sum).Sum / 1MB, 1)
  Ok "$($locales.Count) archivos locales, $($remotos.Count) en el servidor"
  if ($cambios.Count) {
    Write-Host "  Por subir: $($cambios.Count) archivos ($mb MB)" -ForegroundColor White
    $cambios | Group-Object { ($_ -split '/')[0] } | ForEach-Object { Write-Host ("    - {0,-32} {1} archivo(s)" -f $_.Name, $_.Count) }
  } else { Ok "La música del servidor ya está al día" }
  if ($sobrantes.Count) { Aviso "$($sobrantes.Count) archivo(s) en el servidor que ya no existen localmente (se dejan): $($sobrantes[0..([math]::Min(4,$sobrantes.Count-1))] -join ', ')" }

  if ($cambios.Count -and -not $Simular) {
    Paso 3 "Subir música ($mb MB)"
    $lista = Join-Path $env:TEMP "musica-lista.txt"
    $tar = Join-Path $env:TEMP "musica-media.tar"
    [IO.File]::WriteAllLines($lista, [string[]]$cambios, $utf8)
    if (Test-Path $tar) { Remove-Item $tar -Force }
    $r = Ejecutar "tar" @("-cf", $tar, "-C", $media, "-T", $lista)
    if ($r.Codigo -ne 0) { $r.Salida | Out-Host; Falla "No se pudo empaquetar la música" }
    Write-Host "  Subiendo paquete (puede tardar varios minutos)..."
    $t0 = Get-Date
    Subir $tar "/var/tmp/musica-media.tar"
    Ok ("Subido en {0:n0} s" -f ((Get-Date) - $t0).TotalSeconds)
    Remove-Item $tar, $lista -Force
    $codigo = ScriptRemoto "extraer-musica.sh" @"
set -e
sudo mkdir -p $AppDir/musica-media
sudo tar -xf /var/tmp/musica-media.tar -C $AppDir/musica-media
sudo chown -R ${Usuario}:${Usuario} $AppDir/musica-media
rm -f /var/tmp/musica-media.tar
echo "Archivos en el servidor: `$(find $AppDir/musica-media -type f | wc -l)  (`$(du -sh $AppDir/musica-media | cut -f1))"
"@
    if ($codigo -ne 0) { Falla "No se pudo extraer la música en el servidor" }
    Ok "Música publicada en $AppDir/musica-media"
  }
}

# ───────────────────────── 2. Aplicación ─────────────────────────
if (-not $SinApp) {
  Paso 4 "Compilar JAR (Java 17)"
  if (-not $JavaHome) {
    $JavaHome = @("$env:USERPROFILE\.jdks\ms-17*", "$env:USERPROFILE\.jdks\*17*", "C:\Program Files\Java\jdk-17*",
                  "C:\Program Files\Eclipse Adoptium\jdk-17*", "C:\Program Files\Amazon Corretto\jdk17*") |
      ForEach-Object { Get-ChildItem $_ -Directory -ErrorAction SilentlyContinue } |
      Where-Object { Test-Path (Join-Path $_.FullName "bin\javac.exe") } | Select-Object -First 1 -ExpandProperty FullName
  }
  if (-not $JavaHome) { Falla "No se encontró un JDK 17 (el servidor usa Java 17). Indica -JavaHome." }
  if (-not $Maven) {
    $Maven = @((Get-Command mvn.cmd -ErrorAction SilentlyContinue).Source) +
             @(Get-ChildItem "$env:USERPROFILE\.m2\wrapper\dists" -Recurse -Filter mvn.cmd -ErrorAction SilentlyContinue | ForEach-Object FullName) +
             @(Get-ChildItem "C:\Program Files\JetBrains\*\plugins\maven\lib\maven3\bin\mvn.cmd" -ErrorAction SilentlyContinue | ForEach-Object FullName) |
             Where-Object { $_ } | Select-Object -First 1
  }
  if (-not $Maven) { Falla "No se encontró Maven. Indica -Maven C:\ruta\mvn.cmd" }
  Ok "JDK: $JavaHome"
  Ok "Maven: $Maven"

  $env:JAVA_HOME = $JavaHome
  $env:Path = "$JavaHome\bin;$env:Path"
  # Se compila en una copia temporal para no chocar con la app que corre localmente (IntelliJ bloquea target\).
  $build = Join-Path $env:TEMP "campamento-build"
  if (Test-Path $build) { Remove-Item $build -Recurse -Force }
  New-Item -ItemType Directory -Path $build | Out-Null
  Copy-Item (Join-Path $raiz "pom.xml") $build
  $r = Ejecutar "robocopy" @((Join-Path $raiz "src"), (Join-Path $build "src"), "/E", "/NFL", "/NDL", "/NJH", "/NJS", "/NP")
  if ($r.Codigo -ge 8) { $r.Salida | Out-Host; Falla "No se pudo copiar el código fuente" }
  $jar = Join-Path $build "target\administracion-campament.jar"
  Push-Location $build
  try { $r = Ejecutar $Maven @("-q", "-B", "package", "-DskipTests") } finally { Pop-Location }
  if ($r.Codigo -ne 0 -or -not (Test-Path $jar)) { $r.Salida | Select-Object -Last 40 | Out-Host; Falla "La compilación falló" }
  $verif = Ejecutar "tar" @("-tf", $jar)
  foreach ($req in "BOOT-INF/classes/static/campamento-musicos.html", "BOOT-INF/classes/static/musica/canciones.json",
                   "BOOT-INF/classes/sv/bancocuscatlan/campamento/controller/MusicaPublicController.class") {
    if ($verif.Salida -notcontains $req) { Falla "El JAR no contiene $req" }
  }
  Ok ("JAR listo: {0} ({1:n1} MB)" -f $jar, ((Get-Item $jar).Length / 1MB))

  if (-not $Simular) {
    Paso 5 "Subir JAR y reiniciar el servicio"
    Subir $jar "/var/tmp/app.jar.new"
    $rollback = if ($SinRollback) { "false" } else { "true" }
    $codigo = ScriptRemoto "desplegar-app.sh" @"
set -e
cd $AppDir
if [ -f app.jar ]; then sudo cp -f app.jar app.jar.bak; echo "Respaldo: $AppDir/app.jar.bak"; fi
sudo mv -f /var/tmp/app.jar.new app.jar
sudo chown ${Usuario}:${Usuario} app.jar
# La sección de músicos necesita MUSICA_MEDIA_DIR; se agrega si el servicio aún no la tiene.
if ! systemctl show campamento -p Environment | grep -q MUSICA_MEDIA_DIR && ! sudo grep -qs MUSICA_MEDIA_DIR $AppDir/.env; then
  sudo mkdir -p /etc/systemd/system/campamento.service.d
  printf '[Service]\nEnvironment=MUSICA_MEDIA_DIR=$AppDir/musica-media\n' | sudo tee /etc/systemd/system/campamento.service.d/musica.conf >/dev/null
  sudo systemctl daemon-reload
  echo "Agregado MUSICA_MEDIA_DIR=$AppDir/musica-media al servicio"
fi
sudo systemctl restart campamento
echo "Esperando a que la aplicación arranque..."
for i in `$(seq 1 40); do
  code=`$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8091/api/actuator/health || true)
  if [ "`$code" = "200" ]; then echo "Health OK tras `$((i*3)) s"; exit 0; fi
  sleep 3
done
echo "La aplicación no respondió en 120 s. Últimos logs:"
sudo journalctl -u campamento -n 40 --no-pager || true
if [ "$rollback" = "true" ] && [ -f app.jar.bak ]; then
  echo "Restaurando el JAR anterior..."
  sudo cp -f app.jar.bak app.jar && sudo systemctl restart campamento
fi
exit 1
"@
    if ($codigo -ne 0) { Falla "El despliegue falló (se restauró la versión anterior si existía)" }
    Ok "Aplicación desplegada y saludable"
  }
}

# ───────────────────────── 3. Verificación pública ─────────────────────────
if (-not $Simular) {
  Paso 6 "Verificar desde Internet ($UrlPublica)"
  $base = "$UrlPublica/api"
  try {
    $html = Invoke-WebRequest "$base/campamento-musicos.html" -UseBasicParsing -TimeoutSec 30
    Ok "Página de músicos: HTTP $($html.StatusCode)"
    $man = Invoke-RestMethod "$base/v1/campamento/public/musica/manifest" -TimeoutSec 30
    $ids = @($man.canciones.PSObject.Properties.Name)
    $conPistas = @($man.canciones.PSObject.Properties | Where-Object { @($_.Value.stems.PSObject.Properties).Count -eq 6 }).Count
    $conHojas = @($man.canciones.PSObject.Properties | Where-Object { $_.Value.acordes }).Count
    Ok "Manifest: $($ids.Count) alabanzas, $conPistas con 6 pistas, $conHojas con hojas de acordes"
    $prim = $man.canciones.PSObject.Properties | Where-Object { $_.Value.acordes } | Select-Object -First 1
    if ($prim) {
      $ruta = ($prim.Value.acordes.archivos.PSObject.Properties | Select-Object -First 1).Value
      $resp = Invoke-WebRequest "$base/v1/campamento/public/musica/media/${ruta}?descargar=true&nombre=prueba" -UseBasicParsing -Method Head -TimeoutSec 30
      $cd = $resp.Headers["Content-Disposition"]
      if ($cd -match 'f\.txt') { Aviso "La descarga sigue llegando como f.txt: el JAR nuevo no está activo" } else { Ok "Descarga de acordes: $cd" }
    }
  } catch {
    Aviso "No se pudo verificar desde Internet: $($_.Exception.Message)"
  }
  Write-Host ""
  Write-Host "Publicación terminada:" -ForegroundColor Green
  Write-Host "  Músicos: $UrlPublica/api/campamento-musicos.html"
  Write-Host "  Admin:   $UrlPublica/api/campamento-login.html"
} else {
  Write-Host ""
  Write-Host "Simulación terminada: no se cambió nada en el servidor." -ForegroundColor Yellow
}

