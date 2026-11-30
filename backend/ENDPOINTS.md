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

### Autenticación, Verificación OTP y Preferencia de Idioma (`/api/auth`)
- `POST /api/auth/register` → Registra un nuevo usuario con rol `CLIENTE` (`201 Created`) o `TECNICO` (`202 Accepted`, queda pendiente de aprobación). Exige aceptación expresa de la Política de Privacidad (Ley N° 29733), valida política de contraseñas y aplica límite por IP (`429 Too Many Requests` + `Retry-After`).
- `POST /api/auth/login` → Autentica credenciales y emite token JWT junto con `preferredLanguage`, `emailVerified` y `phoneVerified` (`403` si la cuenta está pendiente/observada o inactiva).
- `POST /api/auth/documentos` → Sube un documento privado de postulación técnica (DNI frente/reverso, selfie con DNI, antecedentes o certificado) al ámbito `PRIVATE` devolviendo su `objectKey`.
- `POST /api/auth/verificacion/enviar` → Genera y envía un código OTP de 6 dígitos de un solo uso (vigencia 10 min, cooldown y límite de reenvíos por hora) al canal `EMAIL` o `TELEFONO`.
- `POST /api/auth/verificacion/confirmar` → Valida el código OTP de 6 dígitos y marca `emailVerified` o `phoneVerified` en la cuenta; un técnico no puede ser aprobado sin ambos verificados.
- `POST /api/auth/verificacion/estado-postulacion` → Permite a un técnico pendiente/observado consultar estado y motivo de observación.
- `POST /api/auth/verificacion/reenviar-documentos` → Permite a un técnico observado/rechazado reenviar sus documentos privados corregidos.
- `POST /api/auth/forgot-password` → Solicita restablecimiento de contraseña `{ email }` (`200 OK` genérico, hash SHA-256, vigencia 30 min).
- `POST /api/auth/reset-password` → Restablece la contraseña `{ token, newPassword }` e invalida JWTs previos (`passwordChangedAt`).
- `GET /api/auth/me` → Obtiene los datos del usuario autenticado actual (incluyendo `preferredLanguage`).
- `PUT /api/auth/mi-perfil` → Actualiza datos editables del perfil sin permitir modificar DNI ni nombre/apellido.
- `PATCH /api/auth/idioma` → Persiste el idioma preferido (`es` o `en`) en el perfil del usuario autenticado.

### Privacidad y Derechos ARCO - Ley N° 29733 (`/api/privacidad`)
- `GET /api/privacidad/politica` → Consulta pública de la versión y texto vigente de la Política de Privacidad.
- `GET /api/privacidad/mi-estado` → Consulta el último consentimiento registrado (fecha, versión, IP) y solicitudes ARCO del usuario.
- `POST /api/privacidad/consentimiento` → Registra nueva aceptación auditable con fecha, versión, IP y User-Agent.
- `POST /api/privacidad/solicitar-eliminacion` → Registra solicitud de eliminación/supresión de datos personales.
- `GET /api/admin/privacidad/eliminaciones` → Lista solicitudes ARCO pendientes/resueltas (`ADMIN`).
- `PATCH /api/admin/privacidad/eliminaciones/{id}` → Ejecuta anonimización irreversible o rechaza justificadamente (`ADMIN`).

### Negociación Bilateral de Precio, Reprogramación, Tracking y Pagos (`/api/contratos`)
- `GET /api/contratos/{id}/negociacion` → Devuelve historial completo, `ofertaVigente`, `turnoDe`, rondas usadas/restantes por parte y tiempo restante antes de expirar.
- `POST /api/contratos/{id}/contraoferta` → Envía contraoferta `{ amount, comment }` deduciendo `byRole`/`byName` exclusivamente del JWT autenticado, validando turno alternado, rango `[minPresupuesto, maxPresupuesto]` y `maxContraofertasPorParte`. Marca la oferta previa como `REEMPLAZADA`.
- `PUT /api/contratos/{id}/aceptar` → Acepta explícitamente `{ ofertaId }` vigente cerrando el precio en `ASIGNADA`. Responde `409 Conflict` si el actor intenta aceptar su propia oferta, si `ADMIN` intenta aceptar, si no hay oferta pendiente, si `ofertaId` quedó obsoleto o ante colisión concurrente (`@Version` / bloqueo pesimista). Ignora cualquier `montoAcordado` del cuerpo.
- `PUT /api/contratos/{id}/rechazar` → Rechaza y cierra la negociación pasando la solicitud a `CANCELADA` sin penalidad.
- `GET /api/contratos/{id}/reprogramaciones` → Lista propuestas de reprogramación de horario del contrato.
- `POST /api/contratos/{id}/reprogramar` → Propone nuevo horario (`nuevaFecha`, `nuevaHora`, `motivo`) validando ausencia de solapamientos + buffer de traslado.
- `PUT /api/contratos/{id}/reprogramar/{propuestaId}/responder` → La contraparte acepta o rechaza la reprogramación (`409` si quien propuso intenta auto-aceptar).
- `PUT /api/contratos/{id}/iniciar-ruta` → Cambia estado a `EN_CAMINO` e inicializa el seguimiento.
- `PATCH /api/contratos/{id}/ubicacion` → Recibe `{ lat, lng }` del técnico asignado (solo permitido en `EN_CAMINO`), valida WGS84 y descarta saltos > 120 km/h, calcula `progresoRuta` y `etaMinutos` con Haversine y emite por WebSocket en `/topic/contratos/{id}/tracking`.
- `PUT /api/contratos/{id}/iniciar-ejecucion` → Verifica llegada (`progresoRuta = 100`) y PIN de 4 dígitos pasando a `EN_PROCESO`.
- `PUT /api/contratos/{id}/pagar` y `PUT /api/contratos/{id}/confirmar-liberacion` → Pago protegido en escrow y liberación de fondos a billetera del técnico.

### Asignación Inteligente Multi-Técnico y Agenda (`/api/solicitudes`, `/api/agenda`)
- `POST /api/solicitudes` (con `asignacionAbierta = true` o sin `tecnicoId`) → Crea solicitud abierta y difunde simultáneamente a los `Top N` técnicos mejor puntuados (distancia GPS real, calificación, disponibilidad en agenda, tasa de aceptación y tiempo de respuesta).
- `GET /api/solicitudes/abiertas-invitadas` → Lista invitaciones abiertas vigentes para el técnico autenticado (`TECNICO`).
- `POST /api/solicitudes/{id}/aceptar-abierta` → Adjudica la solicitud al primer técnico que acepta (`@Version` optimista → `409` a competidores simultáneos) e inicia recién entonces la negociación de precio con el ganador. Si vence sin respuesta, `@Scheduled` amplía el radio y reenvía.
- `GET /api/solicitudes/{id}/ranking-asignacion` → Consulta el estado de invitaciones y puntajes de una solicitud abierta.
- `GET /api/agenda/tecnico/{tecnicoId}` → Consulta pública de disponibilidad semanal, bloqueos y citas activas de un técnico.
- `GET /api/agenda/mi-agenda` y `PUT /api/agenda/mi-disponibilidad` → Gestión de franjas semanales `DisponibilidadTecnico` (`TECNICO`).
- `POST /api/agenda/bloqueos` y `DELETE /api/agenda/bloqueos/{id}` → Gestión de `BloqueoAgenda` (vacaciones, citas médicas) (`TECNICO`).

### Analítica Administrativa, Exportaciones y Observabilidad (`/api/admin/metricas`, `/api/admin/listados`, `/actuator`)
- `GET /api/admin/metricas/dashboard?desde=&hasta=&agrupacion=` → Agregaciones JPQL/SQL optimizadas (sin hidratar entidades completas): ingresos y comisiones por periodo, contratos por estado, demanda por distrito/especialidad y mapa de calor, tiempos medios de aceptación y llegada, tasas de cancelación y disputa, ranking de técnicos, promedio de rondas de negociación hasta cerrar precio y tasa de negociaciones rechazadas o vencidas (`ADMIN`).
- `GET /api/admin/metricas/export/excel?tipo={resumen|ingresos|estados|distritos|especialidades|ranking|negociacion}&desde=&hasta=&agrupacion=` y `GET /api/admin/metricas/export/pdf?tipo=...` → Exportación binaria a Excel (`.xlsx` Apache POI) y PDF (OpenPDF) (`ADMIN`).
- `GET /api/admin/listados/usuarios`, `GET /api/admin/listados/contratos`, `GET /api/admin/listados/retiros`, `GET /api/admin/listados/auditoria` → Listados administrativos paginados y filtrados en servidor (`ADMIN`).
- `GET /actuator/health` → Healthcheck público para balanceadores y Docker; `/actuator/info` y `/actuator/metrics` restringidos a `ROLE_ADMIN`. Todas las respuestas propagan `X-Correlation-Id`.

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
