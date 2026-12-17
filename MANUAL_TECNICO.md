# 📘 Manual Técnico — Sistema de Administración de Campamento
**Versión:** 1.0.0  
**Organización:** Banco Cuscatlán — Proyecto Campamento 2026  
**Fecha:** Julio 2026  

---

## Tabla de Contenidos
1. [Descripción General](#1-descripción-general)
2. [Stack Tecnológico](#2-stack-tecnológico)
3. [Arquitectura del Sistema](#3-arquitectura-del-sistema)
4. [Estructura del Proyecto](#4-estructura-del-proyecto)
5. [Requisitos Previos](#5-requisitos-previos)
6. [Instalación y Compilación](#6-instalación-y-compilación)
7. [Configuración — Variables de Entorno](#7-configuración--variables-de-entorno)
8. [Configuración de DynamoDB](#8-configuración-de-dynamodb)
9. [Seguridad y Autenticación JWT](#9-seguridad-y-autenticación-jwt)
10. [Roles y Permisos](#10-roles-y-permisos)
11. [Referencia de Endpoints](#11-referencia-de-endpoints)
12. [Modelos de Datos](#12-modelos-de-datos)
13. [Catálogos y Enumeraciones](#13-catálogos-y-enumeraciones)
14. [Manejo de Errores](#14-manejo-de-errores)
15. [Frontend Estático Embebido](#15-frontend-estático-embebido)
16. [Documentación OpenAPI / Swagger](#16-documentación-openapi--swagger)
17. [Consideraciones de Producción](#17-consideraciones-de-producción)

---

## 1. Descripción General

**administracion-campament** es un servicio REST autónomo desarrollado con Spring Boot 3 que gestiona:

- **Inscripciones** de participantes (pública y autenticada)
- **Usuarios del sistema** con control de acceso por roles (ADMIN, TREASURER, REGISTRAR)
- **Comisiones** organizativas del campamento con seguimiento de presupuesto
- **Movimientos financieros** (ingresos y egresos) por comisión
- **Catálogos** de referencia (iglesias, fuentes de descubrimiento, tallas, género)

El sistema persiste todos los datos en **Amazon DynamoDB** y utiliza **JWT personalizado (HS256)** para autenticación sin dependencia de Spring Security Framework.

**URL base:** `http://localhost:8091/api`

---

## 2. Stack Tecnológico

| Componente | Tecnología | Versión |
|---|---|---|
| Lenguaje | Java | 17 |
| Framework | Spring Boot | 3.2.2 |
| Base de datos | Amazon DynamoDB | AWS SDK v2.41.32 |
| Seguridad | JWT personalizado (HmacSHA256) | — |
| Documentación API | SpringDoc OpenAPI (Swagger UI) | 2.6.0 |
| Reducción de boilerplate | Lombok | 1.18.34 |
| Caché | Caffeine (Spring Cache) | — |
| Serialización | Jackson + JSR-310 | — |
| Build | Maven | 3.x |

---

## 3. Arquitectura del Sistema

```
┌──────────────────────────────────────────────────────┐
│                   Clientes HTTP                      │
│  (Navegador Web / Postman / App Frontend)            │
└───────────────────────┬──────────────────────────────┘
                        │ HTTP / JSON
                        ▼
┌──────────────────────────────────────────────────────┐
│             Spring Boot Application                  │
│  ┌─────────────────────────────────────────────┐    │
│  │   JwtAuthenticationFilter (OncePerRequest)  │    │
│  │   Valida Bearer token en cabecera            │    │
│  │   Authorization                              │    │
│  └───────────────────┬─────────────────────────┘    │
│                      ▼                               │
│  ┌─────────────────────────────────────────────┐    │
│  │         Controllers (REST Layer)            │    │
│  │  Auth / Registration / Commission /         │    │
│  │  Finance / Users / Catalog / Health / Admin │    │
│  └───────────────────┬─────────────────────────┘    │
│                      ▼                               │
│  ┌─────────────────────────────────────────────┐    │
│  │           Services (Business Logic)         │    │
│  └───────────────────┬─────────────────────────┘    │
│                      ▼                               │
│  ┌─────────────────────────────────────────────┐    │
│  │           Repositories (DynamoDB)           │    │
│  └───────────────────┬─────────────────────────┘    │
└──────────────────────┼───────────────────────────────┘
                        │ AWS SDK v2
                        ▼
               ┌─────────────────┐
               │  Amazon DynamoDB │
               │  4 Tablas        │
               └─────────────────┘
```

### Flujo de Autenticación

```
Cliente → POST /api/v1/campamento/auth/login
         → AuthService valida credenciales en DynamoDB
         → JwtService genera token HS256
         → Responde con { token, tokenType, expiresAt, user }

Cliente → Solicitud protegida con cabecera:
         Authorization: Bearer <token>
         → JwtAuthenticationFilter intercepta
         → Valida firma + expiración + issuer
         → Inyecta AuthenticatedUser en HttpServletRequest
         → Controller verifica rol con CampSecurity
```

---

## 4. Estructura del Proyecto

```
src/main/java/sv/bancocuscatlan/campamento/
├── App.java                         ← Punto de entrada Spring Boot
├── config/
│   ├── AwsConfig.java               ← Beans DynamoDB Client y DynamoDbEnhancedClient
│   ├── DynamoDbProperties.java      ← Nombres de tablas (inyectados desde application.yml)
│   ├── JacksonConfig.java           ← Configuración ObjectMapper (ISO-8601 para fechas)
│   ├── JwtProperties.java           ← Secret, expiración e issuer del JWT
│   ├── OpenApiConfig.java           ← Metadata Swagger UI
│   └── SecurityConfig.java          ← Configuración de filtros (sin Spring Security)
├── controller/
│   ├── CampAuthController.java      ← Registro y Login
│   ├── CampCatalogController.java   ← Catálogos públicos
│   ├── CampCommissionController.java← CRUD Comisiones
│   ├── CampFinanceController.java   ← CRUD Movimientos financieros
│   ├── CampRegistrationController.java ← CRUD Inscripciones
│   ├── CampUserController.java      ← Gestión de usuarios
│   ├── DynamoDbAdminController.java ← Creación/verificación de tablas
│   └── HealthController.java        ← Health check
├── dto/                             ← Objetos de transferencia de datos
├── exception/                       ← Excepciones personalizadas y GlobalExceptionHandler
├── model/                           ← Entidades y enumeraciones
├── repository/                      ← Capa de acceso a DynamoDB
├── security/
│   ├── AuthenticatedUser.java       ← Datos del usuario autenticado en request
│   ├── CampSecurity.java            ← Helpers de verificación de roles
│   └── JwtAuthenticationFilter.java ← Filtro JWT (OncePerRequestFilter)
├── service/                         ← Lógica de negocio
└── util/
    └── NormalizationUtils.java      ← Normalización de texto para búsquedas
```

---

## 5. Requisitos Previos

| Requisito | Versión Mínima |
|---|---|
| JDK | 17+ |
| Maven | 3.8+ |
| Cuenta AWS con permisos DynamoDB | — |
| (Opcional) DynamoDB Local | Para desarrollo local |

### Instalar DynamoDB Local (desarrollo)

```bash
# Con Docker
docker run -p 8000:8000 amazon/dynamodb-local

# O descargar el JAR desde:
# https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DynamoDBLocal.html
```

---

## 6. Instalación y Compilación

```bash
# 1. Clonar / descargar el proyecto
cd administracion-campament

# 2. Compilar y empaquetar
mvn clean package -DskipTests

# 3. Ejecutar
java -jar target/administracion-campament.jar

# O en desarrollo con Maven
mvn spring-boot:run
```

El servicio inicia en `http://localhost:8091/api`

---

## 7. Configuración — Variables de Entorno

Todas las propiedades tienen valores por defecto para desarrollo. En producción se deben proporcionar como variables de entorno o parámetros JVM `-D`.

```yaml
# application.yml — Valores y variables de entorno
spring:
  application:
    name: administracion-campament

server:
  port: ${SERVER_PORT:8091}
  servlet:
    context-path: /api

aws:
  region: ${AWS_REGION:us-east-1}
  dynamodb:
    endpoint: ${DYNAMODB_ENDPOINT:}            # Vacío = AWS real; URL = DynamoDB Local
    tables:
      users:             ${TABLE_USERS:camp-users}
      commissions:       ${TABLE_COMMISSIONS:camp-commissions}
      finance-movements: ${TABLE_FINANCE_MOVEMENTS:camp-finance-movements}
      registrations:     ${TABLE_REGISTRATIONS:camp-registrations}
  credentials:
    access-key: ${AWS_ACCESS_KEY_ID:}
    secret-key: ${AWS_SECRET_ACCESS_KEY:}

jwt:
  secret:              ${JWT_SECRET:administracion-campamento-dev-secret-key-2026-segura}
  expiration-minutes:  ${JWT_EXPIRATION_MINUTES:480}   # 8 horas
  issuer:              ${JWT_ISSUER:administracion-campament}
```

### Variables de Entorno en Producción

| Variable | Descripción | Ejemplo |
|---|---|---|
| `SERVER_PORT` | Puerto del servidor | `8091` |
| `AWS_REGION` | Región AWS de DynamoDB | `us-east-1` |
| `DYNAMODB_ENDPOINT` | URL endpoint (solo DynamoDB Local) | `http://localhost:8000` |
| `AWS_ACCESS_KEY_ID` | Access key AWS | `AKIA...` |
| `AWS_SECRET_ACCESS_KEY` | Secret key AWS | `****` |
| `TABLE_USERS` | Nombre tabla usuarios | `camp-users` |
| `TABLE_COMMISSIONS` | Nombre tabla comisiones | `camp-commissions` |
| `TABLE_FINANCE_MOVEMENTS` | Nombre tabla finanzas | `camp-finance-movements` |
| `TABLE_REGISTRATIONS` | Nombre tabla inscripciones | `camp-registrations` |
| `JWT_SECRET` | Clave secreta JWT (≥32 chars) | `mi-clave-super-secreta-prod-2026` |
| `JWT_EXPIRATION_MINUTES` | Expiración del token en minutos | `480` |
| `JWT_ISSUER` | Issuer del token JWT | `administracion-campament` |

> ⚠️ **Nunca exponer `AWS_SECRET_ACCESS_KEY` ni `JWT_SECRET` en código fuente o repositorios.**

---

## 8. Configuración de DynamoDB

### Crear las Tablas (Primera vez)

Al iniciar el sistema por primera vez, las tablas **deben crearse** mediante el endpoint administrativo:

```http
POST /api/v1/admin/dynamodb/tables
```

Este endpoint **no requiere autenticación** y crea las 4 tablas con sus claves de partición:

| Tabla | Clave de Partición |
|---|---|
| `camp-users` | `userId` (String) |
| `camp-commissions` | `commissionId` (String) |
| `camp-finance-movements` | `movementId` (String) |
| `camp-registrations` | `registrationId` (String) |

### Verificar si una Tabla Existe

```http
GET /api/v1/admin/dynamodb/tables/{tableName}/exists
```

### Permisos IAM requeridos

```json
{
  "Effect": "Allow",
  "Action": [
    "dynamodb:CreateTable",
    "dynamodb:DescribeTable",
    "dynamodb:PutItem",
    "dynamodb:GetItem",
    "dynamodb:UpdateItem",
    "dynamodb:DeleteItem",
    "dynamodb:Scan",
    "dynamodb:Query"
  ],
  "Resource": "arn:aws:dynamodb:*:*:table/camp-*"
}
```

---

## 9. Seguridad y Autenticación JWT

### Implementación

El sistema usa una implementación propia de JWT sin librerías externas:
- Algoritmo: **HmacSHA256 (HS256)**
- La firma se calcula con `javax.crypto.Mac`
- Se valida: firma, expiración y campo `issuer`

### Estructura del Token JWT

**Header:**
```json
{ "alg": "HS256", "typ": "JWT" }
```

**Payload:**
```json
{
  "sub": "usuario",
  "iss": "administracion-campament",
  "iat": 1752000000,
  "exp": 1752028800,
  "userId": "uuid-del-usuario",
  "role": "ADMIN"
}
```

### Uso en Peticiones

Incluir el token en todas las peticiones protegidas:

```http
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### Rutas Públicas (sin autenticación)

| Ruta | Descripción |
|---|---|
| `POST /api/v1/campamento/auth/register` | Registro de usuario |
| `POST /api/v1/campamento/auth/login` | Inicio de sesión |
| `POST /api/v1/campamento/public/inscripciones` | Inscripción pública de participante |
| `GET /api/v1/campamento/catalogs` | Catálogos de referencia |
| `GET /api/v1/health` | Estado del servicio |
| `POST /api/v1/admin/dynamodb/tables` | Crear tablas DynamoDB |
| `GET /api/v1/admin/dynamodb/tables/{name}/exists` | Verificar tabla |

---

## 10. Roles y Permisos

El sistema cuenta con 3 roles de usuario:

| Rol | Descripción |
|---|---|
| `ADMIN` | Acceso completo a todos los módulos |
| `TREASURER` | Gestión de finanzas y comisiones |
| `REGISTRAR` | Gestión de inscripciones |

### Matriz de Permisos por Endpoint

| Endpoint | ADMIN | TREASURER | REGISTRAR | Público |
|---|:---:|:---:|:---:|:---:|
| `GET /registrations` | ✅ | ✅ | ✅ | ❌ |
| `POST /registrations` | ✅ | ❌ | ✅ | ❌ |
| `PUT /registrations/{id}` | ✅ | ❌ | ✅ | ❌ |
| `PUT /registrations/{id}/status` | ✅ | ❌ | ✅ | ❌ |
| `DELETE /registrations/{id}` | ✅ | ❌ | ❌ | ❌ |
| `POST /public/inscripciones` | — | — | — | ✅ |
| `GET /commissions` | ✅ | ✅ | ✅ | ❌ |
| `POST /commissions` | ✅ | ✅ | ❌ | ❌ |
| `PUT /commissions/{id}` | ✅ | ✅ | ❌ | ❌ |
| `DELETE /commissions/{id}` | ✅ | ✅ | ❌ | ❌ |
| `POST /commissions/seed-defaults` | ✅ | ❌ | ❌ | ❌ |
| `GET /finance` | ✅ | ✅ | ✅ | ❌ |
| `POST /finance` | ✅ | ✅ | ❌ | ❌ |
| `PUT /finance/{id}` | ✅ | ✅ | ❌ | ❌ |
| `DELETE /finance/{id}` | ✅ | ✅ | ❌ | ❌ |
| `GET /users` | ✅ | ❌ | ❌ | ❌ |
| `PUT /users/{id}` | ✅ | ❌ | ❌ | ❌ |
| `DELETE /users/{id}` | ✅ | ❌ | ❌ | ❌ |

---

## 11. Referencia de Endpoints

**Base URL:** `http://localhost:8091/api`

---

### 🔐 Auth — `/v1/campamento/auth`

#### POST `/register` — Registrar Usuario
> Sin autenticación requerida

**Request Body:**
```json
{
  "username": "maria.lopez",
  "fullName": "María López",
  "email": "maria@iglesia.com",
  "password": "miPass2026",
  "role": "REGISTRAR"
}
```

| Campo | Tipo | Requerido | Validación |
|---|---|:---:|---|
| `username` | String | ✅ | No vacío |
| `fullName` | String | ✅ | No vacío |
| `email` | String | ✅ | Formato email válido |
| `password` | String | ✅ | Mínimo 8 caracteres |
| `role` | Enum | ❌ | `ADMIN`, `TREASURER`, `REGISTRAR` (default: REGISTRAR) |

**Respuesta 200 OK:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiJ9...",
  "tokenType": "Bearer",
  "expiresAt": "2026-07-12T20:00:00Z",
  "user": {
    "userId": "550e8400-e29b-41d4-a716-446655440000",
    "username": "maria.lopez",
    "fullName": "María López",
    "email": "maria@iglesia.com",
    "role": "REGISTRAR",
    "active": true,
    "createdAt": "2026-07-12T12:00:00Z",
    "updatedAt": "2026-07-12T12:00:00Z",
    "lastLoginAt": null
  }
}
```

---

#### POST `/login` — Iniciar Sesión
> Sin autenticación requerida

**Request Body:**
```json
{
  "usernameOrEmail": "maria.lopez",
  "password": "miPass2026"
}
```

| Campo | Tipo | Requerido |
|---|---|:---:|
| `usernameOrEmail` | String | ✅ |
| `password` | String | ✅ |

**Respuesta 200 OK:** (misma estructura que `/register`)

---

### 📋 Inscripciones — `/v1/campamento/registrations`

#### GET `/registrations` — Listar Todas las Inscripciones
> Roles: ADMIN, REGISTRAR, TREASURER

**Respuesta 200 OK:**
```json
[
  {
    "registrationId": "abc-123",
    "fullName": "Juan Pérez",
    "age": 22,
    "email": "juan@correo.com",
    "gender": "MASCULINO",
    "phone": "7777-8888",
    "address": "Col. Escalón, San Salvador",
    "church": "IGLESIA_ELIM",
    "otherChurchName": null,
    "discoverySource": "IGLESIA",
    "tShirtSize": "M",
    "allergies": null,
    "medications": null,
    "emergencyContactName": "Ana Pérez",
    "emergencyContactPhone": "7111-2222",
    "status": "PENDIENTE",
    "registrationDate": "2026-07-12",
    "commissionId": "comm-001",
    "createdAt": "2026-07-12T10:00:00Z",
    "updatedAt": "2026-07-12T10:00:00Z"
  }
]
```

---

#### GET `/registrations/{registrationId}` — Obtener Inscripción por ID
> Roles: ADMIN, REGISTRAR, TREASURER

**Path Params:** `registrationId` — UUID de la inscripción

**Respuesta 200 OK:** Objeto `CampRegistration`

---

#### POST `/registrations` — Crear Inscripción (interna)
> Roles: ADMIN, REGISTRAR

**Request Body:**
```json
{
  "fullName": "Juan Pérez",
  "age": 22,
  "email": "juan@correo.com",
  "gender": "MASCULINO",
  "phone": "7777-8888",
  "address": "Col. Escalón, San Salvador",
  "church": "IGLESIA_ELIM",
  "discoverySource": "IGLESIA",
  "tShirtSize": "M",
  "emergencyContactName": "Ana Pérez",
  "emergencyContactPhone": "7111-2222",
  "status": "PENDIENTE",
  "registrationDate": "2026-07-12",
  "commissionId": "comm-001"
}
```

| Campo | Tipo | Requerido | Validación |
|---|---|:---:|---|
| `fullName` | String | ✅ | No vacío |
| `age` | Integer | ✅ | 1–120 |
| `email` | String | ❌ | Formato email |
| `gender` | Enum | ✅ | `MASCULINO`, `FEMENINO` |
| `phone` | String | ✅ | No vacío |
| `address` | String | ✅ | No vacío |
| `church` | Enum | ✅ | Ver catálogo de iglesias |
| `otherChurchName` | String | ❌ | Requerido si church = OTRO |
| `discoverySource` | Enum | ✅ | `REDES_SOCIALES`, `IGLESIA`, `INVITACION_AMIGO`, `OTRO` |
| `otherDiscoverySource` | String | ❌ | Requerido si discoverySource = OTRO |
| `tShirtSize` | Enum | ✅ | `XS`, `S`, `M`, `L`, `XL`, `XXL` |
| `allergies` | String | ❌ | — |
| `medications` | String | ❌ | — |
| `emergencyContactName` | String | ✅ | No vacío |
| `emergencyContactPhone` | String | ✅ | No vacío |
| `status` | Enum | ❌ | `PENDIENTE`, `CONFIRMADO`, `CANCELADO` (default: PENDING) |
| `registrationDate` | LocalDate | ❌ | Formato `YYYY-MM-DD` |
| `commissionId` | String | ❌ | UUID de comisión |

**Respuesta 200 OK:** Objeto `CampRegistration` creado

---

#### PUT `/registrations/{registrationId}` — Actualizar Inscripción
> Roles: ADMIN, REGISTRAR

**Path Params:** `registrationId`  
**Request Body:** Mismo esquema que POST `/registrations`

---

#### PUT `/registrations/{registrationId}/status` — Cambiar Estado
> Roles: ADMIN, REGISTRAR

**Request Body:**
```json
{
  "status": "CONFIRMADO"
}
```

| Valor | Descripción |
|---|---|
| `PENDING` | Pendiente de confirmación |
| `CONFIRMED` | Inscripción confirmada |
| `CANCELLED` | Inscripción cancelada |

---

#### DELETE `/registrations/{registrationId}` — Eliminar Inscripción
> Rol: ADMIN

**Respuesta:** `204 No Content`

---

#### POST `/public/inscripciones` — Inscripción Pública
> Sin autenticación requerida

**Request Body:** Mismo esquema que POST `/registrations`

> ℹ️ El estado se establece como `PENDING` automáticamente. Se asigna a la comisión "Comision de Inscripciones y Finanzas" (se crea si no existe).

---

### 🏛️ Comisiones — `/v1/campamento/commissions`

#### GET `/commissions` — Listar Comisiones
> Requiere autenticación (cualquier rol)

**Respuesta 200 OK:**
```json
[
  {
    "commissionId": "uuid-comision",
    "name": "Comision de Alabanza",
    "budget": 500.00,
    "responsibleName": "Carlos Mendez",
    "members": ["Ana López", "Pedro García"],
    "description": "Encargada de la alabanza",
    "active": true,
    "totalIncome": 200.00,
    "totalExpenses": 50.00,
    "remainingBudget": 450.00,
    "createdAt": "2026-07-01T00:00:00Z",
    "updatedAt": "2026-07-10T00:00:00Z"
  }
]
```

> ℹ️ `remainingBudget = budget - totalExpenses`

---

#### GET `/commissions/{commissionId}` — Obtener Comisión
> Requiere autenticación

---

#### POST `/commissions` — Crear Comisión
> Roles: ADMIN, TREASURER

**Request Body:**
```json
{
  "name": "Comision de Alabanza",
  "budget": 500.00,
  "responsibleName": "Carlos Mendez",
  "members": ["Ana López", "Pedro García"],
  "description": "Encargada de la alabanza",
  "active": true
}
```

| Campo | Tipo | Requerido |
|---|---|:---:|
| `name` | String | ✅ |
| `budget` | Decimal | ✅ (≥ 0) |
| `responsibleName` | String | ✅ |
| `members` | String[] | ❌ |
| `description` | String | ❌ |
| `active` | Boolean | ❌ (default: true) |

---

#### PUT `/commissions/{commissionId}` — Actualizar Comisión
> Roles: ADMIN, TREASURER

**Request Body:** Mismo esquema que POST

---

#### DELETE `/commissions/{commissionId}` — Eliminar Comisión
> Roles: ADMIN, TREASURER

**Respuesta:** `204 No Content`

---

#### POST `/commissions/seed-defaults` — Inicializar Comisiones Base
> Rol: ADMIN

Crea las 10 comisiones predeterminadas del campamento si no existen:

1. Comision de Alabanza
2. Comision de Sonido y Multimedia
3. Comision de Juegos
4. Comision de Logistica
5. Comision de Talleres
6. Comision de Cocina
7. Comision de Orden y Limpieza
8. Comision de Patrocinio
9. Comision de Inscripciones y Finanzas
10. Comision de Publicidad

**Respuesta 200 OK:** Lista de todas las comisiones actuales

---

### 💰 Finanzas — `/v1/campamento/finance`

#### GET `/finance` — Listar Movimientos
> Requiere autenticación (cualquier rol)

**Respuesta 200 OK:**
```json
[
  {
    "movementId": "uuid-mov",
    "type": "INGRESO",
    "amount": 150.00,
    "movementDate": "2026-07-10",
    "description": "Donación para comisión de cocina",
    "commissionId": "uuid-comision",
    "donorName": "María García",
    "anonymousDonation": false,
    "reference": "REF-001",
    "createdByUserId": "uuid-usuario",
    "createdAt": "2026-07-10T14:00:00Z",
    "updatedAt": "2026-07-10T14:00:00Z"
  }
]
```

---

#### GET `/finance/{movementId}` — Obtener Movimiento
> Requiere autenticación

---

#### POST `/finance` — Registrar Movimiento
> Roles: ADMIN, TREASURER

**Request Body:**
```json
{
  "type": "INGRESO",
  "amount": 150.00,
  "movementDate": "2026-07-10",
  "description": "Donación para comisión de cocina",
  "commissionId": "uuid-comision",
  "donorName": "María García",
  "anonymousDonation": false,
  "reference": "REF-001"
}
```

| Campo | Tipo | Requerido | Validación |
|---|---|:---:|---|
| `type` | Enum | ✅ | `INGRESO`, `EGRESO` |
| `amount` | Decimal | ✅ | > 0.00 |
| `movementDate` | LocalDate | ✅ | `YYYY-MM-DD` |
| `description` | String | ✅ | No vacío |
| `commissionId` | String | ❌ | UUID de comisión |
| `donorName` | String | ❌ | Solo para ingresos |
| `anonymousDonation` | Boolean | ❌ | `true`/`false` |
| `reference` | String | ❌ | Número de referencia/comprobante |

> ℹ️ `createdByUserId` se toma automáticamente del token JWT del usuario autenticado.

---

#### PUT `/finance/{movementId}` — Actualizar Movimiento
> Roles: ADMIN, TREASURER

**Request Body:** Mismo esquema que POST

---

#### DELETE `/finance/{movementId}` — Eliminar Movimiento
> Roles: ADMIN, TREASURER

**Respuesta:** `204 No Content`

---

### 👤 Usuarios — `/v1/campamento/users`

#### GET `/users` — Listar Usuarios
> Rol: ADMIN

**Respuesta 200 OK:**
```json
[
  {
    "userId": "uuid",
    "username": "maria.lopez",
    "fullName": "María López",
    "email": "maria@iglesia.com",
    "role": "REGISTRAR",
    "active": true,
    "createdAt": "2026-07-01T00:00:00Z",
    "updatedAt": "2026-07-01T00:00:00Z",
    "lastLoginAt": "2026-07-12T10:00:00Z"
  }
]
```

> ℹ️ La respuesta **nunca incluye** el hash de contraseña.

---

#### GET `/users/{userId}` — Obtener Usuario
> Rol: ADMIN

---

#### PUT `/users/{userId}` — Actualizar Usuario
> Rol: ADMIN

**Request Body:**
```json
{
  "fullName": "María López Actualizado",
  "email": "maria.nueva@iglesia.com",
  "password": "nuevaContrasena2026",
  "role": "TREASURER",
  "active": true
}
```

| Campo | Tipo | Requerido |
|---|---|:---:|
| `fullName` | String | ❌ |
| `email` | String | ❌ (formato email) |
| `password` | String | ❌ |
| `role` | Enum | ❌ |
| `active` | Boolean | ❌ |

---

#### DELETE `/users/{userId}` — Eliminar Usuario
> Rol: ADMIN

**Respuesta:** `204 No Content`

---

### 📚 Catálogos — `/v1/campamento/catalogs`

#### GET `/catalogs` — Obtener Todos los Catálogos
> Sin autenticación requerida

**Respuesta 200 OK:**
```json
{
  "churches": ["ANTORCHA_ENCENDIDA", "EBEN_EZER", "ENTRE_AMIGOS", "FUENTE_DE_LUZ", "GETSEMANI_SANTA_ROSA", "IGLESIA_DE_DIOS", "IGLESIA_ELIM", "ESMIRNA", "GENERZARETH", "OTRO"],
  "discoverySources": ["REDES_SOCIALES", "IGLESIA", "INVITACION_AMIGO", "OTRO"],
  "genders": ["MASCULINO", "FEMENINO"],
  "tshirtSizes": ["XS", "S", "M", "L", "XL", "XXL"],
  "defaultCommissions": ["Comision de Alabanza", "Comision de Sonido y Multimedia", ...]
}
```

---

### 🏥 Health — `/v1/health`

#### GET `/health` — Estado del Servicio

**Respuesta 200 OK:**
```json
{
  "service": "administracion-campament",
  "status": "UP",
  "timestamp": "2026-07-12T12:00:00Z"
}
```

---

### 🛠️ DynamoDB Admin — `/v1/admin/dynamodb`

#### POST `/tables` — Crear Todas las Tablas

**Respuesta 200 OK:**
```json
{
  "status": "OK",
  "tables": {
    "camp-users": "CREATED",
    "camp-commissions": "ALREADY_EXISTS",
    "camp-finance-movements": "CREATED",
    "camp-registrations": "CREATED"
  },
  "timestamp": "2026-07-12T12:00:00Z"
}
```

#### GET `/tables/{tableName}/exists` — Verificar Tabla

**Respuesta 200 OK:**
```json
{
  "table": "camp-users",
  "exists": true,
  "timestamp": "2026-07-12T12:00:00Z"
}
```

---

## 12. Modelos de Datos

### UserAccount (Tabla: `camp-users`)

| Campo | Tipo | Descripción |
|---|---|---|
| `userId` | String (PK) | UUID único |
| `username` | String | Nombre de usuario |
| `usernameNormalized` | String | Username en minúsculas sin acentos (búsquedas) |
| `fullName` | String | Nombre completo |
| `email` | String | Correo electrónico |
| `emailNormalized` | String | Email normalizado (búsquedas) |
| `passwordHash` | String | Contraseña cifrada (BCrypt o similar) |
| `role` | Enum | `ADMIN`, `TREASURER`, `REGISTRAR` |
| `active` | Boolean | Estado de la cuenta |
| `createdAt` | Instant | Fecha de creación (UTC) |
| `updatedAt` | Instant | Última modificación (UTC) |
| `lastLoginAt` | Instant | Último inicio de sesión (UTC) |

---

### CampRegistration (Tabla: `camp-registrations`)

| Campo | Tipo | Descripción |
|---|---|---|
| `registrationId` | String (PK) | UUID único |
| `fullName` | String | Nombre completo |
| `fullNameNormalized` | String | Nombre normalizado |
| `age` | Integer | Edad |
| `email` | String | Correo |
| `gender` | Enum | `MASCULINO`, `FEMENINO` |
| `phone` | String | Teléfono |
| `address` | String | Dirección |
| `church` | Enum | Iglesia de procedencia |
| `otherChurchName` | String | Nombre si church=OTRO |
| `discoverySource` | Enum | Cómo supo del campamento |
| `tShirtSize` | Enum | Talla de camisa |
| `allergies` | String | Alergias |
| `medications` | String | Medicamentos |
| `emergencyContactName` | String | Nombre contacto emergencia |
| `emergencyContactPhone` | String | Teléfono contacto emergencia |
| `status` | Enum | `PENDIENTE`, `CONFIRMADO`, `CANCELADO` |
| `registrationDate` | LocalDate | Fecha de inscripción |
| `commissionId` | String | FK a comisión |
| `createdAt` | Instant | Creación (UTC) |
| `updatedAt` | Instant | Modificación (UTC) |

---

### CampCommission (Tabla: `camp-commissions`)

| Campo | Tipo | Descripción |
|---|---|---|
| `commissionId` | String (PK) | UUID único |
| `name` | String | Nombre de la comisión |
| `normalizedName` | String | Nombre normalizado (unicidad) |
| `budget` | BigDecimal | Presupuesto asignado |
| `responsibleName` | String | Nombre del responsable |
| `members` | List\<String\> | Lista de integrantes |
| `description` | String | Descripción |
| `active` | Boolean | Estado |
| `createdAt` | Instant | Creación (UTC) |
| `updatedAt` | Instant | Modificación (UTC) |

---

### FinanceMovement (Tabla: `camp-finance-movements`)

| Campo | Tipo | Descripción |
|---|---|---|
| `movementId` | String (PK) | UUID único |
| `type` | Enum | `INGRESO` (ingreso) / `EGRESO` (egreso) |
| `amount` | BigDecimal | Monto del movimiento |
| `movementDate` | LocalDate | Fecha del movimiento |
| `description` | String | Descripción del movimiento |
| `commissionId` | String | FK a comisión (opcional) |
| `donorName` | String | Nombre del donante (ingresos) |
| `anonymousDonation` | Boolean | Donación anónima |
| `reference` | String | Número de referencia |
| `createdByUserId` | String | FK a usuario que registró |
| `createdAt` | Instant | Creación (UTC) |
| `updatedAt` | Instant | Modificación (UTC) |

---

## 13. Catálogos y Enumeraciones

### Iglesias (`ChurchOption`)
| Valor | Descripción |
|---|---|
| `ANTORCHA_ENCENDIDA` | Antorcha Encendida |
| `EBEN_EZER` | Eben Ezer |
| `ENTRE_AMIGOS` | Entre Amigos |
| `FUENTE_DE_LUZ` | Fuente de Luz |
| `GETSEMANI_SANTA_ROSA` | Getsemaní Santa Rosa |
| `IGLESIA_DE_DIOS` | Iglesia de Dios |
| `IGLESIA_ELIM` | Iglesia Elim |
| `ESMIRNA` | Esmirna |
| `GENERZARETH` | Generzareth |
| `OTRO` | Otra iglesia |

### Fuentes de Descubrimiento (`DiscoverySource`)
| Valor | Descripción |
|---|---|
| `REDES_SOCIALES` | Redes sociales |
| `IGLESIA` | Por la iglesia |
| `INVITACION_AMIGO` | Invitación de amigo |
| `OTRO` | Otra fuente |

### Género (`Gender`)
`MASCULINO` | `FEMENINO`

### Talla de Camisa (`TShirtSize`)
`XS` | `S` | `M` | `L` | `XL` | `XXL`

### Estado de Inscripción (`CampRegistrationStatus`)
`PENDIENTE` | `CONFIRMADO` | `CANCELADO`

### Tipo de Movimiento Financiero (`FinanceMovementType`)
`INGRESO` (Ingreso) | `EGRESO` (Egreso)

### Roles de Usuario (`UserRole`)
`ADMIN` | `TREASURER` | `REGISTRAR`

---

## 14. Manejo de Errores

Todas las respuestas de error siguen el formato estándar `ErrorResponse`:

```json
{
  "status": 404,
  "error": "Not Found",
  "message": "Comisión no encontrada: abc-123",
  "timestamp": "2026-07-12T12:00:00Z"
}
```

### Códigos HTTP

| Código | Situación |
|---|---|
| `200 OK` | Operación exitosa |
| `204 No Content` | Eliminación exitosa |
| `400 Bad Request` | Validación fallida o parámetro inválido |
| `401 Unauthorized` | Token ausente, expirado o inválido |
| `403 Forbidden` | Sin permisos para la operación |
| `404 Not Found` | Recurso no encontrado |
| `409 Conflict` | Conflicto de datos (ej. usuario duplicado) |
| `500 Internal Server Error` | Error inesperado del servidor |

### Excepciones Personalizadas

| Excepción | HTTP | Uso |
|---|---|---|
| `NotFoundException` | 404 | Recurso no encontrado en DynamoDB |
| `ConflictException` | 409 | Duplicado (usuario, comisión con mismo nombre) |
| `PersistenceException` | 500 | Error al leer/escribir en DynamoDB |
| `AccessDeniedException` | 403 | Sin rol requerido |
| `MethodArgumentNotValidException` | 400 | Validaciones de bean (`@Valid`) |

---

## 15. Frontend Estático Embebido

El servicio sirve 3 páginas HTML estáticas desde `src/main/resources/static/`:

| Archivo | URL | Descripción |
|---|---|---|
| `campamento-login.html` | `/api/campamento-login.html` | Pantalla de inicio de sesión |
| `campamento-admin.html` | `/api/campamento-admin.html` | Panel de administración completo |
| `campamento-inscripcion.html` | `/api/campamento-inscripcion.html` | Formulario público de inscripción |

Los archivos `.js` correspondientes acompañan cada página y consumen la API REST.

---

## 16. Documentación OpenAPI / Swagger

Con la aplicación en ejecución, acceder a:

| Recurso | URL |
|---|---|
| Swagger UI | `http://localhost:8091/api/swagger-ui.html` |
| OpenAPI JSON | `http://localhost:8091/api/v3/api-docs` |

Los grupos de endpoints en Swagger:
- **Auth** — Registro y autenticación JWT
- **Inscripciones** — Control de inscripciones
- **Comisiones** — Gestión de comisiones
- **Finanzas** — Control de ingresos y egresos
- **Usuarios** — Administración de usuarios
- **Catálogos** — Catálogos para formularios
- **Health** — Estado del servicio
- **DynamoDB Admin** — Creación y verificación de tablas

---

## 17. Consideraciones de Producción

### ✅ Lista de Verificación Pre-Despliegue

- [ ] Cambiar `JWT_SECRET` por una clave aleatoria de al menos 32 caracteres
- [ ] Eliminar credenciales AWS del `application.yml` y usar variables de entorno
- [ ] Configurar `AWS_REGION` y las tablas con nombres definitivos de producción
- [ ] Crear las tablas DynamoDB con `POST /api/v1/admin/dynamodb/tables`
- [ ] Inicializar comisiones base con `POST /api/v1/campamento/commissions/seed-defaults`
- [ ] Crear el usuario ADMIN inicial con `POST /api/v1/campamento/auth/register`
- [ ] Verificar que el health check responda: `GET /api/v1/health`
- [ ] Configurar CORS si el frontend está en dominio diferente

### 🔐 Seguridad Adicional Recomendada

- Colocar el servicio detrás de un API Gateway o Load Balancer con HTTPS/TLS
- Usar AWS IAM Roles para las credenciales en lugar de Access Keys estáticas
- Configurar DynamoDB con capacidad bajo demanda o aprovisionar según carga estimada
- Implementar backups automáticos de las tablas DynamoDB con Point-in-Time Recovery (PITR)
- Revisar periódicamente los tokens JWT expirados y rotar el secreto cada ciclo

### 📦 Empaquetado y Despliegue

```bash
# Generar JAR ejecutable
mvn clean package -DskipTests

# Ejecutar con variables de entorno en producción
java -jar target/administracion-campament.jar \
  -DJWT_SECRET="mi-clave-segura-produccion-2026" \
  -DAWS_REGION="us-east-1" \
  -DAWS_ACCESS_KEY_ID="AKIAXXX" \
  -DAWS_SECRET_ACCESS_KEY="xxxxx" \
  -DSERVER_PORT=8091
```

---

*Documento generado — Sistema Administración Campamento 2026*
