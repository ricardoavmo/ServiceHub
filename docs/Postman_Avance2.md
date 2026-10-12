# Guía de Pruebas en Postman - Avance de Portafolio 2 (APF2)
## ServiceHub: Persistencia, Consultas JPQL, Transacciones y Seguridad Spring Boot + JWT

Esta guía contiene la secuencia paso a paso para validar y recopilar las evidencias requeridas por las consignas del **APF2**.

---

## 1. Configuración del Entorno en Postman

Crea un **Environment** en Postman (ej. `ServiceHub-Local`) con las siguientes variables:

| Variable | Valor Inicial | Descripción |
| :--- | :--- | :--- |
| `baseUrl` | `http://localhost:8080` | URL base del servidor |
| `tokenAdmin` | *(se autollena con script)* | Token JWT del rol ADMIN |
| `tokenTecnico` | *(se autollena con script)* | Token JWT del rol TECNICO |
| `tokenCliente` | *(se autollena con script)* | Token JWT del rol CLIENTE |

> **Script de Postman (Pestaña "Tests" en cada Login):**  
> En la pestaña **Tests** de tus peticiones de Login en Postman, pega este snippet para que el token se guarde automáticamente:
> ```javascript
> if (pm.response.code === 200) {
>     const data = pm.response.json();
>     if (data.rol === "ADMIN") pm.environment.set("tokenAdmin", data.token);
>     if (data.rol === "TECNICO") pm.environment.set("tokenTecnico", data.token);
>     if (data.rol === "CLIENTE") pm.environment.set("tokenCliente", data.token);
>     console.log("Token guardado para rol: " + data.rol);
> }
> ```

---

## 2. Usuarios Semilla Precargados (Demostración)

Al arrancar la aplicación (`DataInitializer`), se precargan automáticamente:

| Usuario | Contraseña | Rol | Permisos Clave |
| :--- | :--- | :--- | :--- |
| `admin` | `admin123` | `ADMIN` | Acceso total, reasignar, crear técnicos, baja lógica |
| `tecnico` | `tecnico123` | `TECNICO` | Carlos Soto (DNI 10203040). Diagnosticar y completar solicitudes |
| `cliente` | `cliente123` | `CLIENTE` | Roberto Gómez (DNI 88776655). Crear solicitudes, historial propio |

---

## 3. Matriz de Evidencias Paso a Paso

### EVIDENCIA A: Autenticación y Generación de Tokens (Consigna 4)

#### A.1 Registro de un nuevo usuario CLIENTE
- **Método:** `POST`
- **URL:** `{{baseUrl}}/api/auth/register`
- **Body (JSON):**
  ```json
  {
    "username": "cliente_juan",
    "password": "password123"
  }
  ```
- **Resultado Esperado (201 Created):** Retorna token JWT y rol `CLIENTE`.

#### A.2 Login de Administrador
- **Método:** `POST`
- **URL:** `{{baseUrl}}/api/auth/login`
- **Body (JSON):**
  ```json
  {
    "username": "admin",
    "password": "admin123"
  }
  ```
- **Resultado Esperado (200 OK):** Retorna token JWT con rol `ADMIN`.

#### A.3 Login de Técnico
- **Método:** `POST`
- **URL:** `{{baseUrl}}/api/auth/login`
- **Body (JSON):**
  ```json
  {
    "username": "tecnico",
    "password": "tecnico123"
  }
  ```
- **Resultado Esperado (200 OK):** Retorna token JWT con rol `TECNICO`.

#### A.4 Login con Contraseña Incorrecta (Prueba 401 Bad Credentials)
- **Método:** `POST`
- **URL:** `{{baseUrl}}/api/auth/login`
- **Body (JSON):**
  ```json
  {
    "username": "admin",
    "password": "password_incorrecto"
  }
  ```
- **Resultado Esperado (401 Unauthorized):**
  ```json
  {
    "error": "Unauthorized",
    "message": "Credenciales inválidas: usuario o contraseña incorrectos"
  }
  ```

---

### EVIDENCIA B: Control de Acceso por Roles (RBAC con @PreAuthorize) (Consigna 3)

#### B.1 Acceso denegado sin Token (Prueba 401 AuthenticationEntryPoint)
- **Método:** `GET`
- **URL:** `{{baseUrl}}/api/solicitudes`
- **Headers:** *(Sin cabecera Authorization)*
- **Resultado Esperado (401 Unauthorized):**
  ```json
  {
    "status": 401,
    "error": "Unauthorized",
    "message": "Acceso denegado: Token JWT ausente, inválido o expirado"
  }
  ```

#### B.2 Acceso denegado por Rol Insuficiente (Prueba 403 Forbidden)
El rol `CLIENTE` intenta crear un técnico (acción exclusiva de `ADMIN`):
- **Método:** `POST`
- **URL:** `{{baseUrl}}/api/tecnicos`
- **Headers:** `Authorization: Bearer {{tokenCliente}}`
- **Body (JSON):**
  ```json
  {
    "nombre": "Pedro",
    "apellido": "Tech",
    "dni": "77665544",
    "email": "pedro@test.com",
    "especialidadId": 1
  }
  ```
- **Resultado Esperado (403 Forbidden):**
  ```json
  {
    "status": 403,
    "error": "Forbidden",
    "message": "Acceso denegado: no cuenta con el rol o permisos necesarios"
  }
  ```

#### B.3 Acceso exitoso con Rol Autorizado (Prueba 201 Created)
El rol `ADMIN` ejecuta la misma creación de técnico:
- **Método:** `POST`
- **URL:** `{{baseUrl}}/api/tecnicos`
- **Headers:** `Authorization: Bearer {{tokenAdmin}}`
- **Body:** Mismo JSON anterior.
- **Resultado Esperado (201 Created):** Técnico creado con éxito en estado `DISPONIBLE`.

---

### EVIDENCIA C: Consultas Personalizadas con JPQL (@Query) (Consigna 2)

#### C.1 Filtrar solicitudes por Estado y Distrito (JPQL)
- **Método:** `GET`
- **URL:** `{{baseUrl}}/api/solicitudes/filtro/estado-distrito?estado=SOLICITADA&distrito=Lima`
- **Headers:** `Authorization: Bearer {{tokenAdmin}}`
- **Resultado Esperado (200 OK):** Lista de solicitudes filtradas mediante `@Query` en `SolicitudRepository`.

#### C.2 Filtrar solicitudes por Rango de Fechas (JPQL - Intervalo Semiabierto)
- **Método:** `GET`
- **URL:** `{{baseUrl}}/api/solicitudes/filtro/fechas?desde=2026-01-01&hasta=2026-12-31`
- **Headers:** `Authorization: Bearer {{tokenAdmin}}`
- **Resultado Esperado (200 OK):** Retorna solicitudes registradas en el rango de fechas.

#### C.3 Filtrar solicitudes por Especialidad Requerida (JPQL)
- **Método:** `GET`
- **URL:** `{{baseUrl}}/api/solicitudes/filtro/especialidad/1`
- **Headers:** `Authorization: Bearer {{tokenAdmin}}`
- **Resultado Esperado (200 OK):** Lista de solicitudes que requieren la especialidad con ID 1 (`INFORMATICA`).

#### C.4 Filtrar técnicos por Calificación Mínima (JPQL)
- **Método:** `GET`
- **URL:** `{{baseUrl}}/api/tecnicos/calificacion-minima?min=4.5`
- **Headers:** `Authorization: Bearer {{tokenCliente}}`
- **Resultado Esperado (200 OK):** Retorna técnicos disponibles con calificación >= 4.5.

---

### EVIDENCIA D: Operación Transaccional y Demostración de Rollback (@Transactional) (Consigna 2)

Esta prueba demuestra que `@Transactional` garantiza la atomicidad en operaciones de múltiples escrituras:

#### D.1 Caso de Éxito: Asignación Normal
1. Crear solicitud (`POST /api/solicitudes`) con `tokenCliente`.
2. Asignar técnico con ID 1 (`POST /api/solicitudes/1/asignar` con body `{"tecnicoId": 1}`) con `tokenAdmin`.
3. El técnico con ID 1 pasa a estado `OCUPADO` y la solicitud a `ASIGNADA`.

#### D.2 Demostración de Rollback Atómico con Reasignación Fallida
Intentamos reasignar la solicitud a un técnico que no cumple las condiciones (ej. no está `DISPONIBLE` o especialidad diferente):
- **Método:** `POST`
- **URL:** `{{baseUrl}}/api/solicitudes/1/reasignar`
- **Headers:** `Authorization: Bearer {{tokenAdmin}}`
- **Body (JSON):**
  ```json
  {
    "tecnicoId": 999
  }
  ```
- **Resultado Esperado (404 Not Found o 409 Conflict):** Lanza excepción de negocio a mitad del proceso.
- **Evidencia del Rollback:**  
  Realiza `GET /api/tecnicos/1`. El técnico anterior **sigue en estado OCUPADO** en la base de datos, demostrando que la liberación previa se revirtió automáticamente gracias a `@Transactional`.

---

### EVIDENCIA E: Baja Lógica (Soft Delete) y Revocación de Acceso

#### E.1 Desactivar Cliente (Baja Lógica)
- **Método:** `DELETE`
- **URL:** `{{baseUrl}}/api/clientes/1`
- **Headers:** `Authorization: Bearer {{tokenAdmin}}`
- **Resultado Esperado (204 No Content):** El cliente pasa a `activo = false` sin borrar su historial ni violar claves foráneas.

#### E.2 Revocación de Token del Usuario Desactivado
- Si el usuario cliente desactivado intenta consultar una solicitud con su token previo:
- **Resultado Esperado (401 Unauthorized):** `JwtAuthenticationFilter` detecta `!userDetails.isEnabled()` y rechaza la petición en tiempo real.
