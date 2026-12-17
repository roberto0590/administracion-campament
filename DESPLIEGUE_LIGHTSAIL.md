# 🚀 Despliegue en AWS Lightsail — Campamento 2026

> **Costo:** $5/mes · **Pipeline CI/CD:** GitHub Actions (GRATIS) · **Tiempo estimado:** ~45 min primera vez

---

## 📋 Tabla de contenido
1. [Prerrequisitos](#1-prerrequisitos)
2. [Crear instancia Lightsail](#2-crear-instancia-lightsail)
3. [Configurar el servidor](#3-configurar-el-servidor)
4. [Subir y correr la aplicación](#4-subir-y-correr-la-aplicación)
5. [Nginx + HTTPS gratuito](#5-nginx--https-gratuito)
6. [Pipeline CI/CD con GitHub Actions (GRATIS)](#6-pipeline-cicd-con-github-actions-gratis)
7. [Variables de entorno y secretos](#7-variables-de-entorno-y-secretos)
8. [Comandos útiles](#8-comandos-útiles)

---

## 1. Prerrequisitos

- Cuenta AWS activa (la misma donde tienes DynamoDB)
- Repo en GitHub (público o privado — ambos funcionan)
- Java 17 instalado localmente para compilar el JAR
- Git instalado

---

## 2. Crear instancia Lightsail

### 2.1 Desde la consola AWS

1. Ir a https://lightsail.aws.amazon.com
2. Click **"Create instance"**
3. Configurar:
   - **Region:** `us-east-1` ← **MISMA región que tu DynamoDB** (muy importante)
   - **Platform:** Linux/Unix
   - **Blueprint:** `OS Only` → `Amazon Linux 2023`
   - **Instance plan:** `$5/month` (1 GB RAM, 1 vCPU, 40 GB SSD)
   - **Instance name:** `campamento-2026`
4. Click **"Create instance"**
5. Esperar ~2 minutos a que esté Running

### 2.2 Crear par de llaves SSH

1. En Lightsail → **Account** → **SSH keys** → **Create new**
2. Nombre: `campamento-key`
3. Descargar el archivo `.pem` → guardarlo en `C:\Users\cesar\.ssh\campamento-key.pem`
4. En PowerShell (dar permisos correctos):
```powershell
icacls "C:\Users\cesar\.ssh\campamento-key.pem" /inheritance:r /grant:r "$($env:USERNAME):(R)"
```

### 2.3 Abrir puertos en el firewall de Lightsail

1. Click en tu instancia → pestaña **Networking**
2. En **IPv4 Firewall** → **Add rule**:
   - TCP puerto `8091` (app directa)
   - TCP puerto `80` (HTTP para Nginx)
   - TCP puerto `443` (HTTPS para SSL)
3. Click **Save**

---

## 3. Configurar el servidor

### 3.1 Conectar por SSH

```powershell
# Desde tu PC
ssh -i "C:\Users\cesar\.ssh\campamento-key.pem" ec2-user@TU_IP_LIGHTSAIL
```

> Reemplaza `TU_IP_LIGHTSAIL` con la IP pública que aparece en tu instancia Lightsail.

### 3.2 Instalar dependencias

```bash
# Actualizar el sistema
sudo dnf update -y

# Instalar Java 17 (Amazon Corretto)
sudo dnf install java-17-amazon-corretto -y

# Verificar instalación
java -version
# Debe mostrar: openjdk version "17.x.x"

# Instalar Nginx (para HTTPS y reverse proxy)
sudo dnf install nginx -y

# Instalar unzip (útil para deployments)
sudo dnf install unzip -y
```

### 3.3 Crear estructura de directorios

```bash
# Crear directorio de la aplicación
sudo mkdir -p /opt/campamento
sudo mkdir -p /var/log/campamento

# Crear usuario para la app (más seguro que usar root)
sudo useradd -r -s /sbin/nologin campamento

# Dar permisos
sudo chown campamento:campamento /opt/campamento
sudo chown campamento:campamento /var/log/campamento
```

### 3.4 Crear archivo de variables de entorno

```bash
sudo nano /opt/campamento/.env
```

Contenido del archivo (reemplaza con tus valores reales):
```bash
SERVER_PORT=8091
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=TU_ACCESS_KEY_AQUI
AWS_SECRET_ACCESS_KEY=TU_SECRET_KEY_AQUI
TABLE_USERS=camp-users
TABLE_COMMISSIONS=camp-commissions
TABLE_FINANCE_MOVEMENTS=camp-finance-movements
TABLE_REGISTRATIONS=camp-registrations
TABLE_TASKS=camp-tasks
JWT_SECRET=tu-secreto-jwt-muy-largo-y-seguro-2026
JWT_EXPIRATION_MINUTES=480
```

```bash
# Proteger el archivo (solo root puede leerlo)
sudo chmod 600 /opt/campamento/.env
sudo chown root:root /opt/campamento/.env
```

---

## 4. Subir y correr la aplicación

### 4.1 Compilar el JAR localmente

```powershell
# Desde tu PC, en la carpeta del proyecto
cd "C:\Users\cesar\Documents\PROYECTOS IJ 2026\administracion-campament"
mvn clean package -DskipTests
```

El JAR quedará en: `target\administracion-campament-0.0.1-SNAPSHOT.jar`

### 4.2 Subir el JAR al servidor

```powershell
# Desde PowerShell en tu PC
scp -i "C:\Users\cesar\.ssh\campamento-key.pem" `
    "target\administracion-campament-0.0.1-SNAPSHOT.jar" `
    ec2-user@TU_IP_LIGHTSAIL:/opt/campamento/app.jar
```

### 4.3 Instalar el servicio systemd

```bash
# En el servidor SSH
sudo cp /opt/campamento/campamento.service /etc/systemd/system/campamento.service
# O crear directamente:
sudo nano /etc/systemd/system/campamento.service
```

Pega el contenido del archivo `lightsail/campamento.service` (incluido en este repo).

```bash
# Activar e iniciar el servicio
sudo systemctl daemon-reload
sudo systemctl enable campamento
sudo systemctl start campamento

# Verificar que está corriendo
sudo systemctl status campamento

# Ver logs en tiempo real
sudo journalctl -u campamento -f
```

---

## 5. Nginx + HTTPS gratuito

### 5.1 Configurar Nginx como reverse proxy

```bash
# Copiar configuración
sudo cp /opt/campamento/nginx-campamento.conf /etc/nginx/conf.d/campamento.conf

# O crear directamente:
sudo nano /etc/nginx/conf.d/campamento.conf
```

Pega el contenido del archivo `lightsail/nginx-campamento.conf`.

```bash
# Probar configuración
sudo nginx -t

# Iniciar y habilitar Nginx
sudo systemctl enable nginx
sudo systemctl start nginx
```

### 5.2 HTTPS gratuito con Let's Encrypt (requiere dominio)

> Solo necesario si tienes un dominio. Si usas solo IP, salta este paso.

```bash
# Instalar Certbot
sudo dnf install certbot python3-certbot-nginx -y

# Obtener certificado SSL gratuito
sudo certbot --nginx -d tudominio.com -d www.tudominio.com

# El certificado se renueva automáticamente cada 90 días
# Verificar renovación automática:
sudo systemctl status certbot-renew.timer
```

---

## 6. Pipeline CI/CD con GitHub Actions (GRATIS)

> **¿Es de cobro extra?** ❌ NO — GitHub Actions incluye **2,000 minutos/mes gratis** en repos privados
> y **minutos ilimitados** en repos públicos. Para este proyecto, nunca se agotarán.

### 6.1 Agregar secretos en GitHub

1. Ve a tu repo en GitHub
2. **Settings** → **Secrets and variables** → **Actions** → **New repository secret**
3. Agregar estos secretos:

| Nombre del secreto | Valor |
|-------------------|-------|
| `LIGHTSAIL_HOST` | IP pública de tu instancia |
| `LIGHTSAIL_USER` | `ec2-user` |
| `LIGHTSAIL_SSH_KEY` | Contenido completo del archivo `.pem` |
| `AWS_ACCESS_KEY_ID` | Tu Access Key de AWS |
| `AWS_SECRET_ACCESS_KEY` | Tu Secret Key de AWS |

**Para el secreto `LIGHTSAIL_SSH_KEY`:** abre el archivo `.pem` con Notepad, copia TODO el contenido (incluyendo las líneas `-----BEGIN RSA PRIVATE KEY-----`) y pégalo como valor del secreto.

### 6.2 Crear el workflow

El archivo `.github/workflows/deploy.yml` ya está incluido en este repo. Así funciona:

```
Push a rama 'main'
       ↓
GitHub Actions se activa
       ↓
1. Checkout del código
2. Setup Java 17
3. mvn clean package (compila el JAR)
4. SCP → sube el JAR a Lightsail
5. SSH → reinicia el servicio
       ↓
✅ App actualizada en ~2 minutos
```

### 6.3 Activar el primer deploy

```bash
# En tu PC, asegúrate de tener los archivos de config:
git add .
git commit -m "feat: configuración de despliegue Lightsail"
git push origin main
```

Ve a tu repo en GitHub → pestaña **Actions** para ver el progreso del deploy.

---

## 7. Variables de entorno y secretos

### ¿Cómo genera una clave JWT segura?

```powershell
# En PowerShell
-join ((65..90) + (97..122) + (48..57) | Get-Random -Count 64 | ForEach-Object {[char]$_})
```

### Política IAM mínima para DynamoDB

Para mayor seguridad, crea un usuario IAM con acceso **solo a DynamoDB**:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "dynamodb:GetItem",
        "dynamodb:PutItem",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem",
        "dynamodb:Scan",
        "dynamodb:Query"
      ],
      "Resource": [
        "arn:aws:dynamodb:us-east-1:*:table/camp-*"
      ]
    }
  ]
}
```

---

## 8. Comandos útiles

### Ver estado del servicio
```bash
sudo systemctl status campamento
```

### Ver logs de la aplicación
```bash
# Últimas 100 líneas
sudo journalctl -u campamento -n 100

# En tiempo real
sudo journalctl -u campamento -f

# Logs de un día específico
sudo journalctl -u campamento --since "2026-08-01" --until "2026-08-02"
```

### Reiniciar la aplicación
```bash
sudo systemctl restart campamento
```

### Actualizar manualmente (sin pipeline)
```powershell
# Desde tu PC — compilar y subir
mvn clean package -DskipTests
scp -i "C:\Users\cesar\.ssh\campamento-key.pem" `
    "target\administracion-campament-0.0.1-SNAPSHOT.jar" `
    ec2-user@TU_IP:/opt/campamento/app.jar

# En el servidor
sudo systemctl restart campamento
```

### Ver uso de recursos
```bash
# CPU y memoria
htop

# Espacio en disco
df -h

# Puertos en uso
sudo ss -tlnp
```

---

## 💰 Resumen de costos

| Servicio | Costo/mes |
|----------|-----------|
| AWS Lightsail (1GB RAM) | $5.00 |
| GitHub Actions CI/CD | $0.00 ✅ |
| Let's Encrypt SSL | $0.00 ✅ |
| DynamoDB (uso bajo) | ~$0.50 – $2.00 |
| **Total estimado** | **~$5.50 – $7.00/mes** |

> DynamoDB cobra por lecturas/escrituras. Con 10 usuarios y pocas transacciones,
> el costo será mínimo (generalmente dentro del free tier de 25 GB + 200M req/mes).

---

## 🔗 URLs de acceso al sistema desplegado

Una vez configurado, el sistema estará disponible en:

```
# Acceso directo por IP
http://TU_IP:8091/api/campamento-login.html

# Con Nginx (puerto 80, sin poner el puerto)
http://TU_IP/api/campamento-login.html

# Con dominio + HTTPS
https://tudominio.com/api/campamento-login.html
```

---

## 🎸 Sección de músicos (acordes + audios)

Página pública: `https://campamento-fdl.duckdns.org/api/campamento-musicos.html` (no requiere login).

### ✅ Publicación en un solo comando (recomendado)

```powershell
cd "C:\Users\cesar\Documents\PROYECTOS IJ 2026\administracion-campament"
powershell -ExecutionPolicy Bypass -File lightsail\publicar.ps1            # música + app
powershell -ExecutionPolicy Bypass -File lightsail\publicar.ps1 -Simular   # solo ver qué haría
powershell -ExecutionPolicy Bypass -File lightsail\publicar.ps1 -SinApp    # solo música
powershell -ExecutionPolicy Bypass -File lightsail\publicar.ps1 -SinMusica # solo app
```

El script: verifica las 12 alabanzas → sube **solo los archivos de `musica-media` que cambiaron**
(compara MD5 con el servidor) → compila el JAR con JDK 17 en una carpeta temporal → lo sube,
respalda el anterior (`app.jar.bak`), reinicia y espera el health check (si falla, **restaura**
el JAR anterior) → comprueba la página pública.

> - Llave SSH: `C:\Users\cesar\.ssh\LightsailDefaultKey-us-east-1.pem` (la `campamento-key.pem` no está autorizada en el servidor).
> - Los archivos grandes se suben a `/var/tmp` (en Amazon Linux `/tmp` está en RAM y no caben).
> - El certificado HTTPS se renueva solo (`certbot-renew.timer` activo). Revisar con `sudo certbot certificates`.

### Proceso manual (referencia)

Los audios **no van dentro del JAR**; se sirven desde la carpeta `musica-media`
(variable `MUSICA_MEDIA_DIR`, ya definida en `campamento.service`).

1. En tu PC, generar audios, pistas separadas y manifest:
   ```powershell
   powershell -ExecutionPolicy Bypass -File tools\musica\descargar-audios.ps1
   powershell -ExecutionPolicy Bypass -File tools\musica\separar-instrumentos.ps1
   node tools\musica\estado-media.mjs   # verifica que cada alabanza tenga original + 6 pistas
   ```
2. Subir la carpeta al servidor:
   ```powershell
   scp -i "C:\Users\cesar\.ssh\campamento-key.pem" -r musica-media ec2-user@TU_IP:/opt/campamento/
   ```
3. Reiniciar: `sudo systemctl restart campamento`

> Con **HTTPS** el cambio de tono usa AudioWorklet (mejor calidad y menos cortes).
> En HTTP funciona con un modo de respaldo (ScriptProcessor).