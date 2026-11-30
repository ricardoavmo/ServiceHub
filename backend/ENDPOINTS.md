# ServiceHub - Documentación Técnica de la API (APF2)

## 1. Arquitectura del Sistema
El backend está implementado con **Spring Boot 4.x**, utilizando una arquitectura en capas desacoplada:

```
[Postman / Cliente Frontend]
            │ (Peticiones HTTP con Bearer JWT)
            ▼
┌────────────────────────────────────────────────────────┐
│               Capa de Seguridad (Security)             │
│   • JwtAuthenticationFilter (valida firma y activo)     │
│   • SecurityConfig (rutas públicas y RBAC)             │
│   • GlobalExceptionHandler (401 BadCredentials, 403)   │
└────────────────────────────────────────────────────────┘
            │
            ▼
┌────────────────────────────────────────────────────────┐
│               Capa de Controladores (REST)             │
│   • @PreAuthorize("hasRole('...')")                    │
│   • Endpoints CRUD, JPQL, Ciclo de Vida y Transacciones│
└────────────────────────────────────────────────────────┘
            │
            ▼
┌────────────────────────────────────────────────────────┐
│               Capa de Negocio (Services)               │
│   • Reglas de negocio, @Transactional y Rollback       │
│   • Asignación automática y Soft Delete                │
└────────────────────────────────────────────────────────┘
            │
            ▼
┌────────────────────────────────────────────────────────┐
│               Capa de Acceso a Datos (Repositories)    │
│   • Spring Data JPA + Consultas personalizadas @Query  │
└────────────────────────────────────────────────────────┘
            │
            ▼
┌────────────────────────────────────────────────────────┐
│               Base de Datos Relacional                 │
│   • MySQL (Producción / Local) / H2 (Memoria / Tests)  │
└────────────────────────────────────────────────────────┘
```

---

## 2. Seguridad y Autenticación Stateless (JWT)

- **Mecanismo:** JSON Web Tokens (JJWT 0.12.6) firmados con algoritmo criptográfico HMAC-SHA256 (clave de 256 bits).
- **Flujo:**
  1. El cliente se autentica en `POST /api/auth/login` o se registra en `POST /api/auth/register`.
  2. El servidor responde con un token JWT y el rol asignado.
  3. En cada petición posterior a recursos protegidos, el cliente envía el header:
     ```http
     Authorization: Bearer <TOKEN_JWT>
     ```
  4. `JwtAuthenticationFilter` intercepta la petición, verifica la firma criptográfica, la vigencia temporal y comprueba que `userDetails.isEnabled() == true`.
  5. `@PreAuthorize` en los controladores autoriza o deniega según el rol.

### Matriz de Roles y Permisos (RBAC)

| Endpoint | Método | ADMIN | TECNICO | CLIENTE | Descripción |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `/api/auth/**` | POST | Público | Público | Público | Registro y Login (sin token) |
| `/api/especialidades` | GET |  |  |  | Listado de especialidades |
| `/api/especialidades/**` | POST/PUT |  | ❌ | ❌ | Gestión de especialidades |
| `/api/clientes` | GET |  |  | ❌ | Listado de clientes |
| `/api/clientes/{id}` | GET |  | ❌ |  | Ver detalle de cliente |
| `/api/clientes` | POST |  | ❌ |  | Registrar perfil (enlaza a usuario) |
| `/api/clientes/{id}` | PUT |  | ❌ |  | Actualizar datos de cliente |
| `/api/clientes/{id}` | DELETE |  | ❌ | ❌ | Baja lógica de cliente |
| `/api/clientes/{id}/reactivar` | PATCH |  | ❌ | ❌ | Reactivación de cliente |
| `/api/tecnicos` | GET |  | ❌ | ❌ | Listado completo de técnicos |
| `/api/tecnicos/disponibles` | GET |  |  |  | Listar técnicos disponibles |
| `/api/tecnicos/calificacion-minima` | GET |  |  |  | Filtro JPQL técnicos por nota |
| `/api/tecnicos` | POST |  | ❌ | ❌ | Crear nuevo técnico |
| `/api/tecnicos/{id}` | DELETE |  | ❌ | ❌ | Baja lógica técnico (INACTIVO) |
| `/api/tecnicos/{id}/reactivar` | PATCH |  | ❌ | ❌ | Reactivación de técnico |
| `/api/solicitudes` | GET |  |  |  | Listar solicitudes |
| `/api/solicitudes` | POST |  | ❌ |  | Crear solicitud (bloquea si inactivo) |
| `/api/solicitudes/{id}/asignar` | POST |  | ❌ | ❌ | Asignación manual de técnico |
| `/api/solicitudes/{id}/asignar-auto`| POST |  | ❌ | ❌ | Asignación automática inteligente |
| `/api/solicitudes/{id}/reasignar` | POST |  | ❌ | ❌ | Reasignación transaccional con rollback |
| `/api/solicitudes/filtro/**` | GET |  |  |  | Filtros JPQL (fechas, distrito, etc.)|
| `/api/solicitudes/{id}/diagnostico`| PUT |  |  | ❌ | Registrar diagnóstico técnico |
| `/api/solicitudes/{id}/completar` | PUT |  |  | ❌ | Finalizar trabajo y liberar técnico |
| `/api/solicitudes/{id}` | DELETE |  | ❌ |  | Cancelación lógica de solicitud |

---

## 3. Catálogo Completo de Endpoints REST

### Autenticación (`/api/auth`)
- `POST /api/auth/register` → Registra un nuevo usuario con rol `CLIENTE` (201 Created) o `TECNICO` (202 Accepted, queda pendiente de aprobación). Valida política de contraseñas (mín. 8 caracteres, letra y número) y aplica límite por IP (`429 Too Many Requests` + `Retry-After`).
- `POST /api/auth/login` → Autentica credenciales y genera token JWT (403 si la cuenta está pendiente o inactiva). Protegido contra fuerza bruta por usuario + IP (máx. 5 fallos en 15 min → `429` + `Retry-After` + registro en `AuditLog`).
- `POST /api/auth/forgot-password` → Solicita restablecimiento de contraseña `{ email }`. Siempre responde `200 OK` con mensaje genérico (evita enumeración), genera token de 32 bytes (guardado solo como hash SHA-256, vigencia 30 min) y envía enlace vía `EmailService` (log en dev / SMTP en prod). Protegido con rate limit por IP.
- `POST /api/auth/reset-password` → Restablece la contraseña `{ token, newPassword }`, valida hash/vigencia/un solo uso, aplica política de contraseñas e invalida sesiones JWT emitidas previamente (`passwordChangedAt`).
- `GET /api/auth/me` → Obtiene los datos del usuario en sesión actual para restaurar contexto en frontend.

### Tracking GPS y Contratos (`/api/contratos`)
- `PUT /api/contratos/{id}/iniciar-ruta` → Cambia estado a `EN_CAMINO` e inicializa el seguimiento.
- `PATCH /api/contratos/{id}/ubicacion` → Recibe `{ lat, lng }` del técnico asignado (solo permitido en `EN_CAMINO`). Valida rango WGS84 y descarta saltos imposibles (> 120 km/h). El backend calcula `progresoRuta` y `etaMinutos` con Haversine (velocidad media urbana configurable `app.tracking.average-speed-kmh`, por defecto 22 km/h) y marca llegada automáticamente a < 50 m. Emite actualizaciones por WebSocket en `/topic/contratos/{id}/tracking`. Fuera de `EN_CAMINO`, `proLat`/`proLng` no se exponen por privacidad.

### Solicitudes de Servicio (`/api/solicitudes`)
- `GET /api/solicitudes` → Lista solicitudes registradas.
- `GET /api/solicitudes/mis-solicitudes` → Lista únicamente las solicitudes asociadas al usuario autenticado.
- `GET /api/solicitudes/{id}` → Obtiene solicitud por ID.
- `POST /api/solicitudes` → Crea solicitud en estado `SOLICITADA` (valida cliente activo).
- `POST /api/solicitudes/{id}/asignar` → Asigna un técnico manualmente (`ADMIN`).
- `POST /api/solicitudes/{id}/asignar-auto` → Asignación automática por cercanía real (Haversine) al domicilio del servicio y calificación (`ADMIN`).
- `POST /api/solicitudes/{id}/reasignar` → Reasigna técnico con garantía atómica `@Transactional` (`ADMIN`).
- `GET /api/solicitudes/filtro/estado-distrito?estado={}&distrito={}` → **JPQL** por estado y distrito.
- `GET /api/solicitudes/filtro/fechas?desde={}&hasta={}` → **JPQL** rango semiabierto `[desde, hasta+1)`.
- `GET /api/solicitudes/filtro/especialidad/{id}` → **JPQL** por especialidad requerida.
- `PUT /api/solicitudes/{id}/diagnostico` → Pasa a `EN_PROCESO` y guarda diagnóstico (valida técnico asignado).
- `PUT /api/solicitudes/{id}/completar` → Pasa a `COMPLETADA` y libera técnico (valida técnico asignado).
- `POST /api/solicitudes/{id}/foto` → Sube fotografía de avería con validación de tipo real por bytes.
- `GET /api/solicitudes/{id}/foto` → Descarga/visualiza la fotografía de avería de la solicitud.
- `DELETE /api/solicitudes/{id}` → Pasa a `CANCELADA` (baja lógica).

### Técnicos (`/api/tecnicos`)
- `GET /api/tecnicos` → Listar técnicos (excluye `INACTIVO` y `PENDIENTE` por defecto).
- `GET /api/tecnicos/pendientes` → Listar técnicos pendientes de aprobación (`ADMIN`).
- `PATCH /api/tecnicos/{id}/aprobar` → Aprueba un técnico pendiente pasando a `DISPONIBLE` y activando su usuario (`ADMIN`).
- `PATCH /api/tecnicos/{id}/rechazar` → Rechaza un técnico pendiente pasando a `INACTIVO` (`ADMIN`).
- `GET /api/tecnicos/disponibles` → Listar técnicos en estado `DISPONIBLE`.
- `GET /api/tecnicos/calificacion-minima?min={}` → **JPQL** técnicos con calificación >= `min`.
- `GET /api/tecnicos/{id}` → Obtiene técnico por ID.
- `POST /api/tecnicos` → Crea nuevo técnico en estado `DISPONIBLE` (`ADMIN`).
- `PUT /api/tecnicos/{id}` → Actualiza datos de técnico (valida pertenencia estricta).
- `DELETE /api/tecnicos/{id}` → Baja lógica (pasa estado a `INACTIVO` y desactiva su usuario).
- `PATCH /api/tecnicos/{id}/reactivar` → Reactiva técnico (pasa estado a `DISPONIBLE`).

### Clientes (`/api/clientes`)
- `GET /api/clientes` → Listar clientes activos.
- `GET /api/clientes/{id}` → Obtiene cliente por ID.
- `POST /api/clientes` → Crea cliente (si lo llama un `CLIENTE`, vincula su `Usuario`).
- `PUT /api/clientes/{id}` → Actualiza información del cliente.
- `DELETE /api/clientes/{id}` → Baja lógica (`activo = false`, revoca acceso a su usuario).
- `PATCH /api/clientes/{id}/reactivar` → Reactivación de cliente (`activo = true` y usuario reactivado).

### Especialidades (`/api/especialidades`)
- `GET /api/especialidades` → Lista especialidades disponibles.
- `POST /api/especialidades` → Crea nueva especialidad (`ADMIN`).

---

## 4. Códigos de Estado HTTP y Manejo Global de Errores

Traducidos de forma centralizada por `GlobalExceptionHandler`:
- `200 OK` / `201 Created` / `204 No Content` → Operaciones exitosas.
- `400 Bad Request` → Fallos de validación `@Valid` (Bean Validation) o datos duplicados (DNI/email).
- `401 Unauthorized` → Token JWT ausente, alterado, expirado o credenciales erróneas en login.
- `403 Forbidden` → Token válido pero rol sin permisos suficientes para el endpoint.
- `404 Not Found` → Recurso no encontrado en base de datos (`ResourceNotFoundException`).
- `409 Conflict` → Regla de negocio infringida o estado inconsistente (`IllegalStateException`).
