# 🌐 Guía de Acceso Remoto — Campamento 2026
> Todas las opciones descritas aquí son **completamente gratuitas**.

---

## 🖥️ URLs del sistema (cuando el servidor está corriendo)

| Página | URL |
|--------|-----|
| **Login administrativo** | `http://HOST:8091/api/campamento-login.html` |
| **Panel administrativo** | `http://HOST:8091/api/campamento-admin.html` |
| **Formulario público de inscripción** | `http://HOST:8091/api/campamento-inscripcion.html` |
| **API Base** | `http://HOST:8091/api/v1/campamento/` |

> Reemplaza `HOST` con la IP o URL según la opción elegida.

---

## ✅ OPCIÓN 1 — Red Local (WiFi/LAN) — La más fácil

> **Requisito:** Todos deben estar conectados al **mismo WiFi o red**.

### Tu IP local: `192.168.1.29`

**Las otras personas acceden directamente con:**
```
http://192.168.1.29:8091/api/campamento-login.html
```

### Paso obligatorio — Abrir el Firewall de Windows (solo una vez):
1. Abre **PowerShell como Administrador** (clic derecho → "Ejecutar como administrador")
2. Pega este comando:
```powershell
netsh advfirewall firewall add rule name="Campamento 8091" dir=in action=allow protocol=TCP localport=8091
```

### ⚠️ Tu IP local puede cambiar si reinicias el router.
Para fijar la IP, en Windows: `Configuración → Red → WiFi → Propiedades → Asignación de IP → Manual`
Pon la misma IP: `192.168.1.29`, máscara: `255.255.255.0`, gateway: `192.168.1.1`

---

## ✅ OPCIÓN 2 — Cloudflare Tunnel — Acceso desde cualquier lugar (GRATIS)

> **Ideal si los miembros están en distintos lugares.**  
> Crea una URL pública permanente tipo `https://campamento-ij.cfargotunnel.com` sin costo.

### Instalación (solo una vez):

1. **Crear cuenta gratis en Cloudflare:** https://dash.cloudflare.com/sign-up

2. **Descargar `cloudflared`** (ejecutable de Windows):  
   https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe  
   Guárdalo como `C:\cloudflared\cloudflared.exe`

3. **Iniciar sesión** (abre el navegador automáticamente):
```powershell
C:\cloudflared\cloudflared.exe login
```

4. **Crear el túnel** (hazlo una sola vez):
```powershell
C:\cloudflared\cloudflared.exe tunnel create campamento-ij-2026
```

5. **Crear el archivo de configuración** en `C:\cloudflared\config.yml`:
```yaml
tunnel: campamento-ij-2026
credentials-file: C:\Users\TU_USUARIO\.cloudflared\campamento-ij-2026.json

ingress:
  - hostname: campamento.tudominio.com   # o el subdominio que asignaste
    service: http://localhost:8091
  - service: http_status:404
```

6. **Ejecutar el túnel** (cada vez que levantes el servidor):
```powershell
C:\cloudflared\cloudflared.exe tunnel run campamento-ij-2026
```

La URL pública aparecerá en la consola. ¡Compártela con tu equipo!

---

## ✅ OPCIÓN 3 — Ngrok — La más rápida de configurar (GRATIS)

> **Gratis, fácil, pero la URL cambia cada vez que reinicias** (en el plan gratuito).  
> Perfecto para sesiones de trabajo puntuales.

### Instalación:

1. Descarga ngrok: https://ngrok.com/download  
   Extrae `ngrok.exe` en `C:\ngrok\`

2. Crea cuenta gratis en https://ngrok.com y copia tu **authtoken** del dashboard.

3. Configura el authtoken (solo una vez):
```powershell
C:\ngrok\ngrok.exe config add-authtoken TU_TOKEN_AQUI
```

4. **Cada vez que quieras dar acceso**, ejecuta:
```powershell
C:\ngrok\ngrok.exe http 8091
```

La consola mostrará algo como:
```
Forwarding  https://abc123.ngrok-free.app → http://localhost:8091
```

Los demás acceden con:
```
https://abc123.ngrok-free.app/api/campamento-login.html
```

---

## ✅ OPCIÓN 4 — Tailscale (Red VPN privada) — La más segura (GRATIS hasta 3 usuarios)

> **Ideal para un equipo pequeño y seguro.** Crea una red privada entre dispositivos.  
> Gratis hasta **3 usuarios** con **100 dispositivos**.  
> Plan gratuito en: https://tailscale.com/pricing

### Instalación:
1. Todos instalan la app de Tailscale: https://tailscale.com/download
2. Todos se agregan a la misma cuenta/red (una persona administra la cuenta)
3. Cada dispositivo recibe una IP fija tipo `100.x.x.x`
4. Los demás acceden con la IP de Tailscale del servidor:
```
http://100.x.x.x:8091/api/campamento-login.html
```

---

## 🚀 Cómo iniciar el servidor

### Desde IntelliJ IDEA:
- Botón verde ▶ en `App.java` o `Run → Run 'App'`

### Desde la terminal:
```powershell
cd "C:\Users\cesar\Documents\PROYECTOS IJ 2026\administracion-campament"
java -jar target\administracion-campament-*.jar
```

> **El servidor debe estar corriendo** para que las otras personas puedan acceder.  
> Puedes cerrar IntelliJ pero **no cierres la terminal** donde corre el servidor.

---

## 📊 Comparativa rápida

| Opción | Costo | Requiere mismo WiFi | URL permanente | Configuración |
|--------|-------|---------------------|----------------|---------------|
| **Red Local** | Gratis | ✅ Sí | IP local fija | Muy fácil |
| **Cloudflare Tunnel** | Gratis | ❌ No | ✅ Sí | Media |
| **Ngrok** | Gratis | ❌ No | ❌ Cambia | Fácil |
| **Tailscale** | Gratis (≤3 usuarios) | ❌ No | ✅ Sí | Media |

### 🎯 Recomendación:
- **Todos en el mismo lugar** (iglesia, reunión) → **Opción 1 (Red Local)**
- **Trabajo remoto / desde casas distintas** → **Opción 3 (Ngrok)** para empezar rápido  
  o **Opción 2 (Cloudflare)** para algo más permanente y profesional

---

## ⚡ Script de inicio rápido

Crea un archivo `INICIAR_SERVIDOR.bat` en el escritorio con este contenido:

```batch
@echo off
title Campamento 2026 - Servidor
echo Iniciando servidor del campamento...
echo.
echo Acceso local:     http://localhost:8091/api/campamento-admin.html
echo Acceso en red:    http://192.168.1.29:8091/api/campamento-admin.html
echo.
cd /d "C:\Users\cesar\Documents\PROYECTOS IJ 2026\administracion-campament"
java -jar target\administracion-campament-0.0.1-SNAPSHOT.jar
pause
```

> Doble clic en este archivo para iniciar el servidor directamente sin abrir IntelliJ.

