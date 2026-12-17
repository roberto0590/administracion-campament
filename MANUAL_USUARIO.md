# 📗 Manual de Usuario — Sistema de Administración de Campamento 2026
**Versión:** 1.0.0  
**Fecha:** Julio 2026  

---

## Tabla de Contenidos
1. [¿Qué es el Sistema?](#1-qué-es-el-sistema)
2. [Acceso al Sistema](#2-acceso-al-sistema)
3. [Roles de Usuario](#3-roles-de-usuario)
4. [Panel de Administración](#4-panel-de-administración)
5. [Módulo de Inscripciones](#5-módulo-de-inscripciones)
6. [Módulo de Comisiones](#6-módulo-de-comisiones)
7. [Módulo de Finanzas](#7-módulo-de-finanzas)
8. [Módulo de Usuarios](#8-módulo-de-usuarios)
9. [Formulario Público de Inscripción](#9-formulario-público-de-inscripción)
10. [Preguntas Frecuentes](#10-preguntas-frecuentes)

---

## 1. ¿Qué es el Sistema?

El **Sistema de Administración de Campamento 2026** es una herramienta digital diseñada para facilitar la organización del campamento. Permite:

- 📝 **Registrar participantes** a través de un formulario público o desde la administración
- 👥 **Gestionar comisiones** con sus responsables, integrantes y presupuesto
- 💰 **Controlar ingresos y egresos** del campamento por comisión
- 👤 **Administrar usuarios del sistema** con diferentes niveles de acceso
- 📊 **Consultar resúmenes financieros** por comisión en tiempo real

---

## 2. Acceso al Sistema

### Páginas disponibles

| Página | URL | Descripción |
|---|---|---|
| Inicio de sesión | `/campamento-login.html` | Para ingresar al sistema |
| Panel administrativo | `/campamento-admin.html` | Gestión completa del campamento |
| Formulario público | `/campamento-inscripcion.html` | Para que los participantes se inscriban |

---

### Iniciar Sesión

1. Abrir el navegador y acceder a la página de inicio de sesión
2. Ingresar el **usuario o correo** y la **contraseña**
3. Hacer clic en **"Entrar"**
4. Si las credenciales son correctas, será redirigido al panel administrativo

> ℹ️ La sesión dura **8 horas** desde el inicio de sesión. Después deberá volver a ingresar.

**Si olvidó su contraseña:** Contactar al administrador del sistema para que la restablezca.

---

### Cerrar Sesión

En el panel administrativo, hacer clic en el botón **"Salir"** en la barra superior.

---

## 3. Roles de Usuario

El sistema tiene 3 tipos de usuarios con diferentes permisos:

### 👑 Administrador (ADMIN)
Tiene acceso completo al sistema. Puede:
- Ver, crear, editar y eliminar **inscripciones**
- Ver, crear, editar y eliminar **comisiones**
- Ver, crear, editar y eliminar **movimientos financieros**
- **Gestionar usuarios** del sistema (crear, editar, desactivar)
- Inicializar las comisiones base del campamento

### 💼 Tesorero (TREASURER)
Enfocado en el área financiera. Puede:
- Ver todas las inscripciones
- Crear, editar y eliminar **comisiones**
- Crear, editar y eliminar **movimientos financieros**

### 📋 Registrador (REGISTRAR)
Enfocado en el registro de participantes. Puede:
- Crear, editar y cambiar el estado de **inscripciones**
- Ver comisiones y movimientos financieros
- No puede eliminar registros ni gestionar usuarios

---

## 4. Panel de Administración

El panel administrativo está organizado en **secciones** en el menú lateral izquierdo:

```
[ Resumen ]
[ Usuarios ]
[ Comisiones ]
[ Finanzas ]
[ Inscripciones ]
```

Cada sección muestra los datos en una **tabla visual** con la información organizada por columnas.

---

## 5. Módulo de Inscripciones

Este módulo permite gestionar todas las personas inscritas al campamento.

### Ver la Lista de Inscritos

La tabla muestra las siguientes columnas para cada participante:

| Columna | Descripción |
|---|---|
| Nombre completo | Nombre del participante y correo (si tiene) |
| Edad | Edad en años |
| Género | Masculino o Femenino |
| Iglesia | Iglesia de procedencia |
| Teléfono | Número de contacto |
| Talla | Talla de camisa |
| Estado | Badge de color según el estado actual |
| Fecha | Fecha de inscripción |

### Estados de Inscripción

Los estados se muestran con un **badge de color**:

| Estado | Color | Significado |
|---|---|---|
| 🟡 **Pendiente** | Amarillo | Inscripción recibida, aún no confirmada |
| 🟢 **Confirmado** | Verde | Participante confirmado para el campamento |
| 🔴 **Cancelado** | Rojo | Inscripción cancelada |

### Crear una Nueva Inscripción

1. Hacer clic en **"Guardar inscripción"** después de completar el formulario del panel de Inscripciones
2. Completar todos los campos obligatorios:

| Campo | Descripción | Obligatorio |
|---|---|:---:|
| Nombre completo | Nombre y apellidos del participante | ✅ |
| Edad | Edad en años (1–120) | ✅ |
| Correo electrónico | Correo del participante | ❌ |
| Género | Masculino / Femenino | ✅ |
| Teléfono | Número de contacto | ✅ |
| Dirección | Dirección de residencia | ✅ |
| Iglesia | Iglesia de procedencia | ✅ |
| Otra iglesia | Nombre si eligió "Otra" | Solo si aplica |
| ¿Cómo supo del campamento? | Fuente de información | ✅ |
| Talla de camisa | XS, S, M, L, XL o XXL | ✅ |
| Alergias | Alergias conocidas | ❌ |
| Medicamentos | Medicamentos que toma | ❌ |
| Contacto de emergencia | Nombre del contacto | ✅ |
| Teléfono de emergencia | Teléfono del contacto | ✅ |
| ID Comisión | ID de la comisión asignada | ❌ |

### Cambiar el Estado de una Inscripción

Para actualizar el estado de un participante se usa el endpoint de estado:

| Valor a enviar | Estado resultante |
|---|---|
| `PENDIENTE` | 🟡 Pendiente |
| `CONFIRMADO` | 🟢 Confirmado |
| `CANCELADO` | 🔴 Cancelado |

### Eliminar una Inscripción

> ⚠️ Solo el **Administrador** puede eliminar inscripciones. Esta acción es **permanente**.

---

## 6. Módulo de Comisiones

Las comisiones son los grupos de trabajo que organizan las diferentes áreas del campamento.

### Comisiones Predeterminadas

El sistema incluye 10 comisiones base. El Administrador puede inicializarlas con el botón **"Inicializar comisiones"**:

| # | Comisión |
|---|---|
| 1 | Comisión de Alabanza |
| 2 | Comisión de Sonido y Multimedia |
| 3 | Comisión de Juegos |
| 4 | Comisión de Logística |
| 5 | Comisión de Talleres |
| 6 | Comisión de Cocina |
| 7 | Comisión de Orden y Limpieza |
| 8 | Comisión de Patrocinio |
| 9 | Comisión de Inscripciones y Finanzas |
| 10 | Comisión de Publicidad |

### Ver la Lista de Comisiones

La tabla muestra para cada comisión:

| Columna | Descripción |
|---|---|
| Nombre | Nombre y descripción de la comisión |
| Responsable | Nombre de la persona a cargo |
| Presupuesto | Monto asignado en dólares |
| Ingresos | Total de ingresos registrados (en verde) |
| Egresos | Total de gastos registrados (en rojo) |
| Saldo | Presupuesto menos egresos |
| Estado | Activa / Inactiva |

### Crear una Nueva Comisión

1. Completar el formulario en la sección **Comisiones**
2. Los campos son:

| Campo | Descripción | Obligatorio |
|---|---|:---:|
| Nombre | Nombre único de la comisión | ✅ |
| Presupuesto (USD) | Monto asignado | ✅ |
| Responsable | Nombre del líder | ✅ |
| Integrantes | Nombres separados por coma | ❌ |
| Descripción | Descripción de la comisión | ❌ |

> ⚠️ No pueden existir dos comisiones con el mismo nombre.

### Cálculo de Saldo

```
Saldo disponible = Presupuesto asignado − Total de egresos
```

---

## 7. Módulo de Finanzas

Este módulo permite registrar y monitorear todos los movimientos de dinero del campamento.

### Tipos de Movimiento

| Tipo | Badge | Descripción | Ejemplo |
|---|---|---|---|
| 💚 **Ingreso** | Verde | Dinero que entra | Donación, pago de inscripción |
| 🔴 **Egreso** | Rojo | Dinero que sale | Compra de materiales, servicios |

### Ver el Historial de Movimientos

La tabla muestra:

| Columna | Descripción |
|---|---|
| Fecha | Fecha del movimiento |
| Tipo | Badge verde (Ingreso) o rojo (Egreso) |
| Monto | Cantidad en USD |
| Descripción | Detalle del movimiento |
| Donante | Nombre del donante o "Anónimo" |
| Referencia | Número de comprobante |

### Registrar un Nuevo Movimiento

1. Ir a la sección **Finanzas**
2. Completar el formulario:

| Campo | Descripción | Obligatorio |
|---|---|:---:|
| Tipo | Ingreso o Egreso | ✅ |
| Monto (USD) | Cantidad mayor a $0.00 | ✅ |
| Fecha | Fecha del movimiento | ✅ |
| Descripción | Detalle del movimiento | ✅ |
| ID Comisión | Comisión relacionada (opcional) | ❌ |
| Donante / Referencia | Nombre del donante o número de comprobante | ❌ |
| Donación anónima | Marcar si el donante prefiere anonimato | ❌ |

> ℹ️ El sistema registra automáticamente **quién creó** el movimiento financiero.

### Buenas Prácticas

✅ Asignar el movimiento a la **comisión correspondiente** para un seguimiento correcto del presupuesto.

✅ Para donaciones, registrar el nombre del donante salvo que prefiera anonimato.

✅ Guardar el número de referencia o comprobante del pago para auditorías.

✅ Registrar los movimientos **el mismo día** que ocurren.

---

## 8. Módulo de Usuarios

> 🔒 Este módulo es exclusivo para el rol **Administrador**.

### Ver la Lista de Usuarios

La tabla muestra:

| Columna | Descripción |
|---|---|
| Usuario | Nombre de usuario del sistema |
| Nombre completo | Nombre real de la persona |
| Correo | Correo electrónico |
| Rol | Badge de color según el rol asignado |
| Estado | Activo (verde) / Inactivo (gris) |
| Último acceso | Fecha del último inicio de sesión |

### Roles y sus Badges

| Rol | Color | Descripción |
|---|---|---|
| Administrador | Morado | Acceso completo |
| Tesorero | Amarillo | Finanzas y comisiones |
| Registrador | Azul | Inscripciones |

### Crear un Nuevo Usuario

Usar la pantalla de **login** (`campamento-login.html`) sección "Registrar usuario":

| Campo | Descripción |
|---|---|
| Usuario | Nombre único de acceso |
| Nombre completo | Nombre real |
| Correo | Email válido |
| Contraseña | Mínimo 8 caracteres |
| Rol | Administrador, Tesorero o Registrador |

### Editar un Usuario

El administrador puede modificar mediante la API:
- Nombre completo
- Correo electrónico
- Contraseña
- Rol
- Estado (activar/desactivar)

> ⚠️ Al **desactivar** un usuario, este ya no podrá iniciar sesión. Es la forma recomendada de revocar acceso sin perder el historial.

---

## 9. Formulario Público de Inscripción

Esta página permite que los participantes se inscriban **sin necesidad de iniciar sesión**.

### URL de Acceso

```
http://[servidor]/api/campamento-inscripcion.html
```

Comparta esta URL:
- En redes sociales
- Por WhatsApp o grupos de la iglesia
- En afiches o publicaciones del campamento

### Información que solicita el formulario

**Datos personales:**
- Nombre completo, edad, correo (opcional), género (Masculino / Femenino), teléfono, dirección

**Datos de iglesia:**
- Iglesia a la que pertenece (lista desplegable)
- Si eligió "Otra", especificar el nombre

**Información del campamento:**
- ¿Cómo se enteró del campamento? (Redes sociales / Por la iglesia / Invitación de amigo / Otra)
- Talla de camisa

**Información médica:**
- Alergias y medicamentos (opcionales)

**Contacto de emergencia:**
- Nombre y teléfono del contacto

### ¿Qué pasa después del envío?

El sistema muestra el mensaje:
> **✅ Inscripción enviada correctamente. Estado: Pendiente de confirmación**

La inscripción queda en estado **Pendiente** hasta que el equipo administrativo la revise y confirme.

---

## 10. Preguntas Frecuentes

### ¿Por qué no puedo acceder a cierta función?
Cada rol tiene permisos diferentes. Si no puede ver o usar una función, su rol no tiene acceso. Contacte al administrador.

### ¿Qué hago si olvido mi contraseña?
El administrador puede restablecer su contraseña desde el módulo de Usuarios.

### ¿Por qué mi sesión se cerró sola?
Las sesiones expiran automáticamente después de **8 horas** por seguridad.

### ¿Se puede recuperar una inscripción eliminada?
No. Use el estado **Cancelado** en lugar de eliminar si desea conservar el historial.

### ¿Cómo se calcula el saldo de una comisión?

```
Saldo disponible = Presupuesto asignado − Total de egresos
```

### ¿A qué comisión va una inscripción pública?
Las inscripciones del formulario público se asignan automáticamente a la **"Comisión de Inscripciones y Finanzas"**.

### ¿En qué moneda opera el sistema?
Todos los montos son en **dólares americanos (USD)**.

### ¿Cómo sé si el sistema está funcionando?
Acceder a `/api/v1/health`. Si responde `"status": "UP"`, el sistema está activo.

---

## Glosario

| Término | Descripción |
|---|---|
| **Inscripción** | Registro de un participante en el campamento |
| **Comisión** | Grupo de trabajo para una tarea específica del campamento |
| **Ingreso** | Dinero que entra al campamento (donación, pago, etc.) |
| **Egreso** | Dinero que sale del campamento (compra, gasto, etc.) |
| **Pendiente** | Inscripción recibida, sin confirmar aún |
| **Confirmado** | Participante confirmado para el campamento |
| **Cancelado** | Inscripción cancelada |
| **Administrador** | Rol con acceso completo al sistema |
| **Tesorero** | Rol enfocado en finanzas |
| **Registrador** | Rol enfocado en inscripciones |
| **JWT** | Token de seguridad para autenticación |
| **Saldo disponible** | Presupuesto asignado menos los egresos registrados |

---

*Sistema de Administración de Campamento 2026 — Manual de Usuario v1.0.0*
