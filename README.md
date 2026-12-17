# administracion-campament

Proyecto Maven independiente para administrar el campamento usando Spring Boot, DynamoDB y autenticación JWT.

## Funcionalidades

- Registro y login de usuarios administrativos.
- Gestión de comisiones del campamento.
- Control de ingresos y egresos.
- Gestión de inscripciones.
- Formulario público de inscripción.
- Creación de tablas DynamoDB desde la API.

## Requisitos

- Java 17+
- Maven 3.8+
- AWS con acceso a DynamoDB o DynamoDB Local

## Ejecutar

```powershell
cd "C:\Users\cesar\Documents\PROYECTOS 2026\orch-whatsapp-business\administracion-campament"
mvn clean package
mvn spring-boot:run
```

## URLs

- Swagger: `http://localhost:8091/api/swagger-ui.html`
- Login campamento: `http://localhost:8091/api/campamento-login.html`
- Panel admin: `http://localhost:8091/api/campamento-admin.html`
- Inscripción pública: `http://localhost:8091/api/campamento-inscripcion.html`

## Endpoints principales

- `POST /api/v1/campamento/auth/register`
- `POST /api/v1/campamento/auth/login`
- `POST /api/v1/admin/dynamodb/tables`
- `GET /api/v1/campamento/catalogs`
- `POST /api/v1/campamento/public/inscripciones`

## Notas

- Las contraseñas se almacenan con hash PBKDF2.
- El token JWT usa HMAC SHA-256.
- El primer usuario registrado puede operar como administrador.

