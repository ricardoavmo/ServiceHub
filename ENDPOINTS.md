# ServiceHub - Documentación Técnica Preliminar APF1

## Arquitectura inicial
```
[Postman / Angular Futuro] -> [API REST Spring Boot :8080] -> [H2 en memoria]
                                controller -> service -> repository -> Jpa/H2
                                           -> DTO (validación) -> Entity
```

## Entidades (Diagrama)
```
Cliente 1--* SolicitudServicio *--1 Especialidad (requerida)
Tecnico *--1 Especialidad (propia)    Solicitud *--0..1 Tecnico (asignado)
Tecnico: estado DISPONIBLE/OCUPADO, distrito, calificacion
Solicitud: estado SOLICITADA/ASIGNADA/EN_PROCESO/COMPLETADA, prioridad BAJA/MEDIA/ALTA/URGENTE
```

## Endpoints implementados

| Método | URL | Descripción | Body entrada | Respuesta |
|--------|-----|-------------|--------------|-----------|
| GET | /api/especialidades | Listar especialidades | - | [ {id, nombre, descripcion} ] |
| POST | /api/especialidades | Crear especialidad | {nombre, descripcion} | 201 + objeto |
| GET | /api/clientes | Listar clientes | - | [ClienteDTO] |
| GET | /api/clientes/{id} | Obtener cliente | - | ClienteDTO o 404 |
| POST | /api/clientes | Registrar cliente | ClienteDTO (validado) | 201 + ClienteDTO |
| GET | /api/tecnicos | Listar técnicos | - | [TecnicoDTO] |
| GET | /api/tecnicos/disponibles | Listar disponibles | - | [TecnicoDTO] |
| POST | /api/tecnicos | Registrar técnico | TecnicoDTO | 201 |
| GET | /api/solicitudes | Listar solicitudes | - | [SolicitudDTO.Response] |
| GET | /api/solicitudes/{id} | Obtener solicitud | - | SolicitudDTO.Response |
| POST | /api/solicitudes | Crear solicitud | SolicitudDTO.CreateRequest | 201 |
| POST | /api/solicitudes/{id}/asignar-auto | Asignación automática | - | 200 + solicitud ASIGNADA |
| POST | /api/solicitudes/{id}/asignar | Asignación manual | {tecnicoId} | 200 |
| PUT | /api/clientes/{id} | Actualizar cliente | ClienteDTO (validado) | 200 + ClienteDTO |
| DELETE | /api/clientes/{id} | Eliminar cliente | - | 204 (409 si tiene solicitudes) |
| PUT | /api/tecnicos/{id} | Actualizar técnico | TecnicoDTO (validado) | 200 + TecnicoDTO |
| DELETE | /api/tecnicos/{id} | Eliminar técnico | - | 204 |
| PUT | /api/solicitudes/{id}/diagnostico | Registrar diagnóstico → EN_PROCESO | {diagnostico} | 200 (409 si no está ASIGNADA) |
| PUT | /api/solicitudes/{id}/completar | Completar solicitud → COMPLETADA | - | 200 (409 si no está EN_PROCESO) |
| DELETE | /api/solicitudes/{id} | Cancelar solicitud (borrado lógico) | - | 200 (409 si ya COMPLETADA) |

### Validaciones
- `@NotBlank`, `@Email`, `@Size` en DTOs -> capturadas por `GlobalExceptionHandler:22` devuelve 400 con `details` por campo
- Duplicados DNI/email -> 400
- Técnico no disponible o especialidad no coincide -> 409/400

### Ejemplos Postman

**POST /api/clientes**
```json
{
  "nombre": "Juan", "apellido": "Perez", "dni": "12345678",
  "email": "juan@test.com", "telefono": "999888777",
  "direccion": "Av. Lima 123", "distrito": "Lima"
}
```

**POST /api/tecnicos**
```json
{
  "nombre": "Carlos", "apellido": "Tech", "dni": "87654321",
  "telefono": "999111222", "email": "carlos@servicehub.com",
  "especialidadId": 1, "distrito": "Lima", "calificacion": 4.8
}
```

**POST /api/solicitudes**
```json
{
  "titulo": "Reparación laptop no enciende",
  "descripcion": "Laptop Dell Inspiron no enciende, posible falla de placa madre",
  "direccionServicio": "Av. Lima 123", "distrito": "Lima",
  "prioridad": "ALTA", "clienteId": 1, "especialidadRequeridaId": 1
}
```

**POST /api/solicitudes/1/asignar-auto** -> sin body, asigna mejor técnico disponible mismo distrito+especialidad ordenado por calificación

## TDD
Ver `src/test/java/com/servicehub/service/SolicitudServiceTest.java:18` comentario:
- Se escribió test `crearSolicitud_debeAsignarEstadoSolicitada()` antes de implementar `SolicitudService.crear()`
- Se escribieron tests de error (cliente inexistente, sin técnicos) antes de los `throw`
- Se usa `@ExtendWith(MockitoExtension.class)` + `@Mock` + `@InjectMocks` para aislar service de repositories

## DTO vs Entity
DTO (Data Transfer Object) = objeto que viaja por la API. No expone la entidad JPA directamente.
Evita exponer campos internos y permite `@Valid`. MapStruct es una librería para mapear Entity<->DTO automáticamente; para APF1 usamos mapeo manual (`toDTO`/`toEntity` en Services) para mantener simple y sin dependencias extra. Se puede migrar a MapStruct después.

## Cómo probar sin Angular (APF1 solo back)
```bash
./mvnw spring-boot:run
# H2: http://localhost:8080/h2-console (JDBC URL jdbc:h2:mem:servicehub_db, user sa)
# Probar con Postman importando ServiceHub.postman_collection.json
```
