# 📱 Documentación Técnica — Integración WhatsApp
## Campamento 2026 · Sistema de Administración

> **Versión:** 1.0 · **Fecha:** Julio 2026  
> **Autor:** Sistema de Administración Campamento 2026

---

## Índice

1. [Resumen de la implementación](#1-resumen-de-la-implementación)
2. [Arquitectura general](#2-arquitectura-general)
3. [Opción A — Botones de recordatorio en el panel](#3-opción-a--botones-de-recordatorio-en-el-panel)
4. [Opción B — Bot de automatización](#4-opción-b--bot-de-automatización)
5. [Instalación y configuración del bot](#5-instalación-y-configuración-del-bot)
6. [Referencia de la API del bot](#6-referencia-de-la-api-del-bot)
7. [Obtener el Token JWT](#7-obtener-el-token-jwt)
8. [Configurar teléfonos por comisión](#8-configurar-teléfonos-por-comisión)
9. [Formato del mensaje](#9-formato-del-mensaje)
10. [Caché de teléfonos en el navegador](#10-caché-de-teléfonos-en-el-navegador)
11. [Scheduler automático](#11-scheduler-automático)
12. [Archivos modificados / creados](#12-archivos-modificados--creados)
13. [Flujo completo paso a paso](#13-flujo-completo-paso-a-paso)
14. [Errores frecuentes y soluciones](#14-errores-frecuentes-y-soluciones)
15. [Consideraciones de seguridad](#15-consideraciones-de-seguridad)

---

## 1. Resumen de la implementación

Se implementaron **dos modalidades** de envío de recordatorios por WhatsApp para tareas y comisiones, ambas **completamente gratuitas**:

| Característica | Opción A (Botón manual) | Opción B (Bot automático) |
|---|---|---|
| **Costo** | $0.00 | $0.00 |
| **Riesgo de bloqueo** | Ninguno | Bajo (uso moderado) |
| **Requiere Node.js** | No | Sí |
| **Automatización** | Manual (1 clic) | Automática (cron diario) |
| **Instalación** | Ya activa | Requiere configuración |
| **Tecnología** | `wa.me` links | `whatsapp-web.js` |

---

## 2. Arquitectura general

```
┌─────────────────────────────────────────────────────────┐
│                   Navegador (Panel Admin)                │
│                                                         │
│  campamento-admin.js                                    │
│  ┌──────────────────────────────────────────────────┐  │
│  │  sendWhatsAppReminder(taskId)                    │  │
│  │    └─→ Modal con teléfono + mensaje editable     │  │
│  │    └─→ window.open(wa.me/PHONE?text=MSG)         │  │
│  │                                                  │  │
│  │  sendCommissionReminder(commissionId)            │  │
│  │    └─→ Modal con resumen de tareas activas       │  │
│  │    └─→ window.open(wa.me/PHONE?text=MSG)         │  │
│  └──────────────────────────────────────────────────┘  │
└────────────────────────┬────────────────────────────────┘
                         │ (Opción B únicamente)
                         ▼
┌─────────────────────────────────────────────────────────┐
│              Bot Node.js (whatsapp-bot/bot.js)          │
│              Puerto: 3001                               │
│                                                         │
│  ┌─────────────────────────────────────────────────┐   │
│  │  Express REST API                               │   │
│  │  GET  /status      → estado del bot             │   │
│  │  POST /send        → enviar mensaje libre       │   │
│  │  POST /send-task   → recordatorio de tarea      │   │
│  └─────────────────────────────────────────────────┘   │
│                         │                               │
│  ┌─────────────────────────────────────────────────┐   │
│  │  whatsapp-web.js                                │   │
│  │  Automatiza WhatsApp Web en background          │   │
│  │  (Chromium headless + sesión autenticada)       │   │
│  └─────────────────────────────────────────────────┘   │
│                         │                               │
│  ┌─────────────────────────────────────────────────┐   │
│  │  node-cron  →  Diariamente a las 08:00          │   │
│  │  1. GET /api/v1/campamento/tasks/pending        │   │
│  │  2. GET /api/v1/campamento/commissions          │   │
│  │  3. Filtra tareas próximas a vencer             │   │
│  │  4. Envía mensaje por cada tarea               │   │
│  └─────────────────────────────────────────────────┘   │
└────────────────────────┬────────────────────────────────┘
                         │ HTTP (WhatsApp Web)
                         ▼
              ┌─────────────────────┐
              │  WhatsApp (cuenta   │
              │  vinculada por QR)  │
              └─────────────────────┘
                         │
                         ▼
              ┌─────────────────────┐
              │  Teléfono del       │
              │  responsable de la  │
              │  comisión / tarea   │
              └─────────────────────┘
```

---

## 3. Opción A — Botones de recordatorio en el panel

### 3.1 ¿Qué hace?

Agrega dos botones verdes de WhatsApp directamente en el panel administrativo:

- **En la tabla de Tareas**: botón `WhatsApp` en cada fila → abre un modal para enviar el recordatorio de esa tarea específica.
- **En la tabla de Comisiones**: botón `WhatsApp` en cada fila → abre un modal con el resumen de todas las tareas activas de esa comisión.

Al hacer clic en "Abrir WhatsApp" dentro del modal, el sistema abre WhatsApp Web (o la app móvil si se usa desde el celular) con el número y el mensaje pre-cargados. El usuario solo presiona **Enviar**.

### 3.2 Tecnología utilizada

Utiliza la URL oficial de WhatsApp para envío de mensajes pre-cargados:

```
https://api.whatsapp.com/send?phone=NUMERO&text=MENSAJE_CODIFICADO
```

Esta URL es parte de la **API pública oficial de Meta** para WhatsApp, completamente gratuita y sin límites de uso. No requiere registro ni cuenta empresarial.

### 3.3 Funciones implementadas en `campamento-admin.js`

#### `getWaPhones()` / `saveWaPhone(key, phone)`
Almacena y recupera los teléfonos ingresados en el `localStorage` del navegador para no tener que escribirlos de nuevo.

```javascript
// Clave de almacenamiento en localStorage
const WA_PHONES_KEY = "campamento.wa.phones";

// Guardar: clave = commissionId o assignedTo o taskId
saveWaPhone("uuid-comision-cocina", "50370000000");

// Recuperar
const phones = getWaPhones();
// → { "uuid-comision-cocina": "50370000000", ... }
```

#### `cleanPhone(raw)`
Limpia el número de teléfono eliminando espacios, guiones, paréntesis y el símbolo `+`.

```javascript
cleanPhone("+503 7000-0000")  // → "50370000000"
cleanPhone("(503) 7000 0000") // → "50370000000"
```

#### `buildWaUrl(phone, text)`
Construye la URL de WhatsApp con el número y el mensaje codificado.

```javascript
buildWaUrl("50370000000", "Hola!")
// → "https://api.whatsapp.com/send?phone=50370000000&text=Hola!"
```

#### `buildReminderMessage(task)`
Construye el mensaje de recordatorio completo a partir del objeto `CampTask`. Incluye:
- Nombre del responsable
- Título y descripción de la tarea
- Nombre de la comisión (obtenido del store local)
- Fecha límite con indicador de urgencia (vencida / hoy / mañana / próxima)
- Prioridad con emoji de color
- Estado actual

#### `window.sendWhatsAppReminder(taskId)`
Función global asignada a `window` para ser llamada desde el HTML generado dinámicamente. Abre el modal de envío para una tarea individual.

**Parámetros:**
- `taskId` (string): UUID de la tarea a recordar.

**Flujo:**
1. Busca la tarea en el store local (`getData("tasks", taskId)`).
2. Carga el teléfono guardado previamente (si existe) desde `localStorage`.
3. Genera el mensaje con `buildReminderMessage(task)`.
4. Abre el modal con el teléfono y mensaje pre-cargados y editables.
5. Al confirmar: guarda el teléfono en cache y abre `wa.me` link en nueva pestaña.

#### `window.sendCommissionReminder(commissionId)`
Función global para enviar un resumen de **todas las tareas activas** (estado PENDIENTE o EN_PROGRESO) de una comisión.

**Parámetros:**
- `commissionId` (string): UUID de la comisión.

**Flujo:**
1. Filtra las tareas del store que pertenecen a la comisión y están activas.
2. Genera una lista con título, fecha y estado de cada tarea.
3. Abre modal con el resumen y campo de teléfono.
4. Al confirmar: abre `wa.me` link.

### 3.4 Cambios en `campamento-admin.html`

Se agregó la clase CSS `.btn-whatsapp`:

```css
.btn-whatsapp { background: #25d366; color: #fff; }
.btn-whatsapp:hover { background: #128c7e; }
```

---

## 4. Opción B — Bot de automatización

### 4.1 ¿Qué hace?

Un microservicio Node.js independiente que:

1. **Se conecta a WhatsApp** usando una cuenta real (la tuya) mediante un código QR de vinculación (igual que WhatsApp Web).
2. **Expone una API REST** en el puerto `3001` para enviar mensajes programáticamente.
3. **Ejecuta un scheduler diario** (por defecto a las 08:00 AM) que revisa tareas próximas a vencer y envía recordatorios automáticos.

### 4.2 Dependencias Node.js (`package.json`)

```json
{
  "dependencies": {
    "whatsapp-web.js": "^1.26.0",   // cliente no oficial de WhatsApp Web
    "qrcode-terminal": "^0.12.0",  // muestra el QR en consola
    "express": "^4.18.2",          // servidor HTTP para la API REST
    "node-cron": "^3.0.3",         // scheduler de tareas programadas
    "axios": "^1.6.0"              // cliente HTTP para llamar a la API del campamento
  }
}
```

### 4.3 Cómo funciona `whatsapp-web.js`

La librería `whatsapp-web.js` automatiza una instancia de Chromium (navegador headless) que simula ser WhatsApp Web. La autenticación se realiza escaneando un QR con el celular una única vez; la sesión se guarda localmente en `.wwebjs_auth/` y se reutiliza en los siguientes arranques.

**Eventos principales del cliente:**

| Evento | Descripción |
|--------|-------------|
| `qr` | Se emite al iniciar si no hay sesión guardada. Muestra el QR en consola. |
| `ready` | La sesión está activa. El bot puede enviar mensajes. |
| `auth_failure` | Fallo de autenticación. Hay que borrar `.wwebjs_auth/` y re-escanear. |
| `disconnected` | El celular cerró la sesión remota o se desconectó. |

---

## 5. Instalación y configuración del bot

### 5.1 Requisitos previos

| Software | Versión mínima | Descarga |
|----------|---------------|----------|
| **Node.js** | 18 LTS o superior | https://nodejs.org |
| **npm** | Incluido con Node.js | — |
| **WhatsApp** instalado en un celular | Cualquier versión | — |

Verifica la instalación:
```powershell
node --version   # debe mostrar v18.x.x o superior
npm --version    # debe mostrar 9.x.x o superior
```

### 5.2 Instalación de dependencias

```powershell
# Desde la raíz del proyecto
cd "C:\Users\cesar\Documents\PROYECTOS IJ 2026\administracion-campament\whatsapp-bot"
npm install
```

> **Nota:** La primera instalación descarga Chromium (~150 MB). Puede tardar 2-5 minutos según la velocidad de internet.

### 5.3 Configuración inicial en `bot.js`

Abre el archivo `whatsapp-bot/bot.js` y edita el objeto `CONFIG`:

```javascript
const CONFIG = {
  // 1. Puerto del bot (dejar en 3001 si no hay conflicto)
  botPort: 3001,

  // 2. URL base de la API del campamento
  //    Si el servidor corre en el mismo PC: http://localhost:8091/api
  //    Si corre en otra máquina: http://192.168.1.29:8091/api
  apiBase: "http://localhost:8091/api",

  // 3. Token JWT del administrador (ver sección 7)
  adminToken: "eyJhbGciOiJIUzI1NiJ9...",

  // 4. Teléfonos de cada comisión (ver sección 8)
  commissionPhones: {
    "uuid-comision-cocina":    "50370000000",
    "uuid-comision-alabanza":  "50375555555",
    "uuid-comision-logistica": "50378888888",
  },

  // 5. Teléfono del coordinador principal para alertas sin comisión asignada
  defaultAdminPhone: "50370000000",

  // 6. Horario del recordatorio automático (formato cron)
  //    "0 8 * * *"  = todos los días a las 08:00 AM
  //    "0 8 * * 1"  = solo los lunes a las 08:00 AM
  //    "0 8,20 * * *" = a las 08:00 y 20:00 todos los días
  cronSchedule: "0 8 * * *",

  // 7. Días de anticipación para recordatorios automáticos
  //    2 = recordar si faltan 2 días o menos (o ya venció)
  reminderDaysBefore: 2,
};
```

### 5.4 Primer inicio y vinculación con WhatsApp

**Opción 1 — Usando el .bat (recomendado en Windows):**
```
Doble clic en: whatsapp-bot/INICIAR_BOT.bat
```

**Opción 2 — Desde terminal:**
```powershell
cd whatsapp-bot
node bot.js
```

**Proceso de vinculación:**
1. Al iniciar por primera vez, aparece un código QR en la consola.
2. Abre WhatsApp en tu celular.
3. Ve a **Configuración → Dispositivos vinculados → Vincular un dispositivo**.
4. Escanea el código QR con la cámara.
5. Espera el mensaje `✅ Bot de WhatsApp conectado y listo!`

> **La sesión se guarda** en `.wwebjs_auth/`. Los próximos inicios no pedirán el QR.

### 5.5 Inicios posteriores

Una vez vinculado, simplemente ejecuta:
```powershell
node bot.js
# O doble clic en INICIAR_BOT.bat
```

El bot se conectará automáticamente sin pedir QR.

---

## 6. Referencia de la API del bot

El bot expone una API REST en `http://localhost:3001`.

### `GET /status`

Verifica si el bot está conectado y listo para enviar mensajes.

**Respuesta exitosa (200):**
```json
{
  "connected": true,
  "message": "Bot conectado y listo",
  "timestamp": "2026-07-12T08:00:00.000Z"
}
```

**Respuesta cuando no está conectado (200):**
```json
{
  "connected": false,
  "message": "Bot no conectado — escanea el QR",
  "timestamp": "2026-07-12T08:00:00.000Z"
}
```

---

### `POST /send`

Envía un mensaje de texto libre a un número de WhatsApp.

**Body (JSON):**
```json
{
  "phone": "50370000000",
  "message": "Hola! Este es un mensaje de prueba."
}
```

**Respuesta exitosa (200):**
```json
{
  "ok": true,
  "to": "50370000000"
}
```

**Respuesta de error (400):**
```json
{ "error": "phone y message son obligatorios" }
```

**Respuesta de error (500):**
```json
{ "error": "Bot de WhatsApp no está conectado. Escanea el QR primero." }
```

**Ejemplo con `curl`:**
```bash
curl -X POST http://localhost:3001/send \
  -H "Content-Type: application/json" \
  -d '{"phone":"50370000000","message":"Hola desde el sistema!"}'
```

**Ejemplo con PowerShell:**
```powershell
Invoke-RestMethod -Uri "http://localhost:3001/send" `
  -Method Post `
  -ContentType "application/json" `
  -Body '{"phone":"50370000000","message":"Hola!"}'
```

---

### `POST /send-task`

Obtiene una tarea del sistema del campamento y envía su recordatorio formateado.

**Body (JSON):**
```json
{
  "taskId": "uuid-de-la-tarea",
  "phone":  "50370000000",
  "apiToken": "eyJhbGci..." 
}
```

> `apiToken` es opcional si ya está configurado `CONFIG.adminToken` en `bot.js`.

**Respuesta exitosa (200):**
```json
{
  "ok": true,
  "to": "50370000000",
  "taskTitle": "Entregar plan de menú"
}
```

**Flujo interno:**
1. Llama a `GET /api/v1/campamento/tasks/{taskId}` con el token JWT.
2. Si la tarea tiene `commissionId`, llama a `GET /api/v1/campamento/commissions/{id}`.
3. Construye el mensaje con `buildTaskReminder(task, commissionName)`.
4. Envía el mensaje vía `whatsapp-web.js`.

---

## 7. Obtener el Token JWT

El bot necesita un token JWT válido para consultar la API del campamento. Para obtenerlo:

### Método 1 — Desde el navegador (recomendado)

1. Inicia sesión en el panel admin: `http://localhost:8091/api/campamento-login.html`
2. Abre la **consola del navegador** (`F12` → pestaña "Consola")
3. Ejecuta:
```javascript
localStorage.getItem('campamento.jwt')
```
4. Copia el valor que aparece (comienza con `eyJ...`)
5. Pégalo en `CONFIG.adminToken` en `bot.js`

### Método 2 — Via curl/Postman

```bash
curl -X POST http://localhost:8091/api/v1/campamento/auth/login \
  -H "Content-Type: application/json" \
  -d '{"usernameOrEmail":"admin","password":"tu_password"}'
```

Respuesta:
```json
{
  "token": "eyJhbGciOiJIUzI1NiJ9...",
  "user": { "username": "admin", "role": "ADMIN" }
}
```

> **Importante:** El token expira en **480 minutos** (8 horas) por defecto. Para el bot de automatización es recomendable regenerarlo periódicamente o aumentar la expiración en `application.yml`:
> ```yaml
> jwt:
>   expiration-minutes: ${JWT_EXPIRATION_MINUTES:43200}  # 30 días
> ```

---

## 8. Configurar teléfonos por comisión

### 8.1 Obtener los IDs de las comisiones

Los UUID de las comisiones se obtienen del panel admin:

1. Ve al panel: `http://localhost:8091/api/campamento-admin.html`
2. Abre la sección **Comisiones** y haz clic en "Actualizar"
3. O consulta directamente la API:

```bash
curl -H "Authorization: Bearer TU_TOKEN" \
  http://localhost:8091/api/v1/campamento/commissions
```

Respuesta de ejemplo:
```json
[
  {
    "commissionId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "name": "Comisión de Cocina",
    "responsibleName": "María López"
  },
  {
    "commissionId": "b2c3d4e5-f6a7-8901-bcde-f01234567891",
    "name": "Comisión de Alabanza",
    "responsibleName": "Carlos Martínez"
  }
]
```

### 8.2 Agregar al `CONFIG` en `bot.js`

```javascript
commissionPhones: {
  "a1b2c3d4-e5f6-7890-abcd-ef1234567890": "50370000000",  // Cocina - María
  "b2c3d4e5-f6a7-8901-bcde-f01234567891": "50375555555",  // Alabanza - Carlos
},
```

### 8.3 Formato de números telefónicos

| País | Código | Ejemplo |
|------|--------|---------|
| El Salvador | 503 | `50370000000` |
| Guatemala | 502 | `50230000000` |
| Honduras | 504 | `50490000000` |
| México | 52 | `5215512345678` |

> **Regla:** Código de país + número, **sin `+`**, **sin espacios**, **sin guiones**.

---

## 9. Formato del mensaje

### 9.1 Mensaje de tarea individual (Opción A y B)

```
🏕️ *Campamento 2026 — Recordatorio de tarea*

Hola, *Juan Pérez*! 👋

⚠️ *TAREA VENCIDA* hace 1 día(s)

📌 *Tarea:* Entregar plan de menú
🏢 *Comisión:* Comisión de Cocina
📝 Menú completo para los 3 días del campamento
📅 *Fecha límite:* 2026-07-11
🔴 *Prioridad:* ALTA
📊 *Estado actual:* Pendiente

or favor no se te olvide realizarla
o si necesitas ayuda puedes informarnos. ¡Gracias! 🙏

_Campamento 2026 — Sistema de Administración_
```

### 9.2 Indicadores de urgencia según fecha

| Situación | Indicador |
|-----------|-----------|
| Tarea vencida | `⚠️ TAREA VENCIDA hace N día(s)` |
| Vence hoy | `⏰ ¡FECHA LÍMITE HOY!` |
| Vence mañana | `⏰ ¡FECHA LÍMITE MAÑANA!` |
| Vence en ≤ N días | `⏰ Faltan N días para la fecha límite` |
| Fecha futura normal | *(sin indicador)* |

### 9.3 Indicadores de prioridad

| Prioridad | Emoji |
|-----------|-------|
| ALTA | 🔴 |
| MEDIA | 🟡 |
| BAJA | 🟢 |

### 9.4 Mensaje de resumen de comisión (Opción A)

```
🏕️ *Campamento 2026 — Resumen de tareas*

Hola equipo de *Comisión de Cocina*! 👋

Aquí está el resumen de sus tareas activas:

• Entregar plan de menú — 2026-07-11 ⚠️ VENCIDA [Pendiente]
• Comprar insumos para desayuno — 2026-07-15 [En progreso]
• Preparar lista de alérgenos — 2026-07-18 [Pendiente]

Por favor no se te olvide realizarla
o si necesitas ayuda puedes informarnos. ¡Gracias! 🙏

_Campamento 2026 — Equqipo de Logistica_
```

---

## 10. Caché de teléfonos en el navegador

Los teléfonos ingresados en el modal de WhatsApp se guardan automáticamente en el `localStorage` del navegador bajo la clave `campamento.wa.phones`.

### Estructura almacenada

```json
{
  "a1b2c3d4-e5f6-7890-abcd-ef1234567890": "50370000000",
  "b2c3d4e5-f6a7-8901-bcde-f01234567891": "50375555555",
  "uuid-tarea-especifica": "50378888888"
}
```

**Clave de lookup (por prioridad):**
1. `commissionId` — si la tarea tiene comisión asignada
2. `assignedTo` — nombre del responsable si no hay comisión
3. `taskId` — el ID de la tarea como fallback

### Visualizar y limpiar el caché

Desde la consola del navegador (`F12`):

```javascript
// Ver todos los teléfonos guardados
JSON.parse(localStorage.getItem('campamento.wa.phones'))

// Borrar el caché completo
localStorage.removeItem('campamento.wa.phones')

// Agregar un teléfono manualmente
const phones = JSON.parse(localStorage.getItem('campamento.wa.phones') || '{}')
phones['uuid-comision'] = '50370000000'
localStorage.setItem('campamento.wa.phones', JSON.stringify(phones))
```

---

## 11. Scheduler automático

El bot ejecuta automáticamente el envío de recordatorios según el horario configurado en `CONFIG.cronSchedule`.

### 11.1 Formato cron

```
┌────────────── minuto (0-59)
│  ┌─────────── hora (0-23)
│  │  ┌──────── día del mes (1-31)
│  │  │  ┌───── mes (1-12)
│  │  │  │  ┌── día de la semana (0=Domingo, 6=Sábado)
│  │  │  │  │
"0  8  *  *  *"   → 8:00 AM todos los días
"0  8  *  *  1"   → 8:00 AM cada lunes
"0  8,20 * * *"   → 8:00 AM y 8:00 PM todos los días
"0  7  *  *  1-5" → 7:00 AM de lunes a viernes
```

### 11.2 Lógica de selección de tareas

El scheduler solo envía recordatorio si se cumplen **todas** estas condiciones:
1. La tarea tiene estado `PENDIENTE` o `EN_PROGRESO`
2. La tarea tiene `dueDate` (fecha límite) asignada
3. `dueDate - hoy ≤ CONFIG.reminderDaysBefore` (es decir, vence pronto o ya venció)

### 11.3 Resolución del teléfono de destino

```
¿La tarea tiene commissionId?
    └─ SÍ → Busca en CONFIG.commissionPhones[commissionId]
         └─ ¿Encontrado? → Envía a ese número
         └─ No encontrado → Envía a CONFIG.defaultAdminPhone
    └─ NO → Envía a CONFIG.defaultAdminPhone
```

### 11.4 Pausa entre mensajes

Para evitar que WhatsApp detecte envío masivo, hay una pausa de **1.5 segundos** entre cada mensaje:
```javascript
await new Promise(r => setTimeout(r, 1500));
```

---

## 12. Archivos modificados / creados

### 12.1 Archivos nuevos

```
whatsapp-bot/
├── package.json        → dependencias Node.js
├── bot.js              → código del bot (microservicio)
├── INICIAR_BOT.bat     → script de inicio para Windows
└── .wwebjs_auth/       → sesión de WhatsApp (se crea al vincular, NO versionar)
```

### 12.2 Archivos modificados

```
src/main/resources/static/
├── campamento-admin.html   → añadida clase CSS .btn-whatsapp
└── campamento-admin.js     → añadidas funciones y botones de WhatsApp

target/classes/static/      → copias sincronizadas de los archivos anteriores
```

### 12.3 Cambios en `campamento-admin.js`

| Elemento | Tipo | Descripción |
|----------|------|-------------|
| `WA_PHONES_KEY` | Constante | Clave de localStorage para teléfonos |
| `getWaPhones()` | Función | Lee el mapa de teléfonos del localStorage |
| `saveWaPhone(key, phone)` | Función | Guarda un teléfono en localStorage |
| `cleanPhone(raw)` | Función | Normaliza número telefónico |
| `buildWaUrl(phone, text)` | Función | Construye URL de WhatsApp |
| `buildReminderMessage(task)` | Función | Genera mensaje formateado de tarea |
| `window.sendWhatsAppReminder(taskId)` | Función global | Abre modal de recordatorio de tarea |
| `window.sendCommissionReminder(commId)` | Función global | Abre modal de resumen de comisión |
| `openModal(...)` | Modificada | Soporta etiqueta personalizada en botón Guardar |
| Botón en `renderTasksTable` | HTML dinámico | Botón WhatsApp verde en cada fila de tarea |
| Botón en `renderCommissions` | HTML dinámico | Botón WhatsApp verde en cada fila de comisión |

### 12.4 Agregar a `.gitignore` (si usas Git)

```gitignore
# WhatsApp bot - sesión y módulos
whatsapp-bot/node_modules/
whatsapp-bot/.wwebjs_auth/
whatsapp-bot/.wwebjs_cache/
```

---

## 13. Flujo completo paso a paso

### Flujo A — Recordatorio manual desde el panel

```
1. El administrador abre el panel admin
   └─→ http://localhost:8091/api/campamento-admin.html

2. Va a la sección "Tareas" y carga la lista

3. En una tarea con fecha próxima a vencer, hace clic en [WhatsApp]
   └─→ Se llama window.sendWhatsAppReminder(taskId)

4. Aparece el modal con:
   ├─ Información de la comisión
   ├─ Campo de teléfono (pre-cargado si fue usado antes)
   └─ Mensaje editable generado automáticamente

5. El administrador revisa/edita el mensaje y escribe el teléfono

6. Hace clic en [Abrir WhatsApp]
   └─→ Se guarda el teléfono en localStorage
   └─→ Se abre: https://api.whatsapp.com/send?phone=503...&text=...

7. WhatsApp Web (o la app) se abre con el chat listo
   └─→ El administrador presiona ENVIAR en WhatsApp
```

### Flujo B — Recordatorio automático del bot

```
1. El bot corre en segundo plano (node bot.js)
   └─→ Sesión de WhatsApp activa desde vinculación QR

2. Cada día a las 08:00 AM (configurable)
   └─→ node-cron ejecuta la función de recordatorios

3. El bot llama a la API del campamento:
   ├─ GET /api/v1/campamento/tasks/pending  → tareas activas
   └─ GET /api/v1/campamento/commissions   → info de comisiones

4. Para cada tarea activa:
   ├─ ¿Vence en ≤ 2 días o ya venció?
   │    └─ SÍ → Continúa
   │    └─ NO → Omite esta tarea
   ├─ Busca teléfono en CONFIG.commissionPhones
   ├─ Construye mensaje formateado
   ├─ Envía mensaje vía whatsapp-web.js
   └─ Espera 1.5s antes del siguiente

5. Registra en consola: "Recordatorios enviados: 3/10"
```

---

## 14. Errores frecuentes y soluciones

### Error: `Cannot find module 'whatsapp-web.js'`
**Causa:** Las dependencias no están instaladas.  
**Solución:**
```powershell
cd whatsapp-bot
npm install
```

### Error: `Bot de WhatsApp no está conectado`
**Causa:** El bot no fue iniciado o la sesión venció.  
**Solución:** Inicia el bot con `node bot.js` o `INICIAR_BOT.bat` y escanea el QR.

### Error: `auth_failure` (fallo de autenticación)
**Causa:** La sesión guardada es inválida (WhatsApp se actualizó o la sesión expiró).  
**Solución:**
```powershell
# Borrar la sesión y volver a vincular
Remove-Item -Recurse -Force "whatsapp-bot\.wwebjs_auth"
node whatsapp-bot/bot.js   # volver a escanear el QR
```

### Error: `401 Unauthorized` en `/send-task`
**Causa:** El token JWT es inválido o expiró.  
**Solución:** Genera un nuevo token siguiendo la [sección 7](#7-obtener-el-token-jwt).

### El mensaje no llega al destinatario
**Posibles causas:**
1. El número no tiene WhatsApp → verifica que el número tenga cuenta activa.
2. Formato de número incorrecto → usa solo dígitos con código de país, sin `+`.
3. El bot fue bloqueado por WhatsApp → crea una nueva sesión con otro número.

### La URL de `wa.me` no abre WhatsApp
**Causa:** El navegador no tiene WhatsApp Web abierto o no reconoce el protocolo.  
**Solución:** Abrir https://web.whatsapp.com primero y luego volver a hacer clic en el botón.

---

## 15. Consideraciones de seguridad

### Token JWT en `bot.js`
El archivo `bot.js` contiene el token JWT en texto plano. Se recomienda:

**Opción recomendada — Variable de entorno:**
```javascript
// En bot.js, cambiar:
adminToken: "PEGA_AQUI_TU_TOKEN_JWT",

// Por:
adminToken: process.env.CAMP_JWT_TOKEN || "",
```

```powershell
# Iniciar con la variable de entorno:
$env:CAMP_JWT_TOKEN = "eyJhbGci..."
node bot.js
```

### Sesión de WhatsApp (`.wwebjs_auth/`)
La carpeta `.wwebjs_auth/` contiene la sesión activa de WhatsApp. **No debe:**
- Subirse a GitHub/GitLab (agregar a `.gitignore`)
- Compartirse con otras personas
- Almacenarse en servicios en la nube no cifrados

### Puerto del bot (`3001`)
La API del bot escucha en `localhost:3001` sin autenticación. Si el servidor está expuesto a internet, considera agregar autenticación básica al middleware de Express:

```javascript
// Agregar en bot.js antes de las rutas:
app.use((req, res, next) => {
  const auth = req.headers['x-bot-secret'];
  if (auth !== 'TU_SECRET_AQUI') return res.status(401).json({ error: 'No autorizado' });
  next();
});
```

---

*Documentación generada para el Sistema de Administración Campamento 2026*  
*Fecha: Julio 2026*

