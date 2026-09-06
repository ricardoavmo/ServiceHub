# DESARROLLO WEB INTEGRADO (100000ST61) - APF1
## ServiceHub – Plataforma Web para Gestión de Servicios Técnicos a Domicilio
**Unidad 1 – API REST | Semana 10 – SET 2026**

> **Portada (completar):** Curso: Desarrollo Web Integrado | Tema: ServiceHub APF1 | Integrantes: [Nombres] | Docente: [Nombre] | Ciclo: [Ciclo] | 2026

---

### 1. Definición inicial del sistema

**1.1 Nombre del proyecto:** ServiceHub

**1.2 Planteamiento del problema y alcance Fase 1 (APF1):**
Empresas de servicios a domicilio (informática, redes, hardware) reciben solicitudes desordenadas por WhatsApp/llamadas sin control de disponibilidad, especialidad ni ubicación del técnico. Esto genera demoras, asignación incorrecta y pérdida de satisfacción.

*Alcance APF1:* API REST back-end funcional con entidades mínimas, endpoints básicos y pruebas TDD. No incluye JWT/Roles ni Angular (fase 2). Se usa BD en memoria H2 para validar endpoints vía Postman.

**1.3 Justificación de la elección:** El sector informática tiene alta demanda de soporte a domicilio (formateo, reparación de laptops, instalación de redes). La problemática es replicable y permite demostrar criterios reales de asignación. Se estudió el flujo real: Cliente solicita -> empresa clasifica por prioridad/especialidad -> busca técnico disponible por distrito -> asigna -> ejecuta diagnóstico -> evalúa.

**1.4 Usuarios del sistema (roles esperados - fase final):**
- `CLIENTE`: registra solicitudes, ve estado, evalúa.
- `TECNICO`: recibe asignaciones, actualiza diagnóstico/estado.
- `ADMIN`: gestiona técnicos, especialidades, dashboard y asignación manual/automática.
*APF1:* sin autenticación, se simulan los 3 roles vía endpoints.

**1.5 Diagrama básico de entidades principales (APF1 - 4 entidades):**
```
Especialidad (1) ──< (N) Tecnico
   ▲                      │
   │                      │ (asignado 0..1)
   │                      ▼
   └────────── (N) SolicitudServicio (N) ──> (1) Cliente

Cliente: id, nombre, apellido, dni*, email*, telefono, direccion, distrito
Especialidad: id, nombre* (INFORMATICA, REDES, SOPORTE_SOFTWARE, HARDWARE), descripcion
Tecnico: id, nombre, apellido, dni*, telefono, email, especialidad*, estado(DISPONIBLE/OCUPADO), distrito, calificacion, serviciosCompletados
SolicitudServicio: id, titulo, descripcion, direccionServicio, distrito, prioridad(BAJA/MEDIA/ALTA/URGENTE), estado(SOLICITADA/ASIGNADA/EN_PROCESO/COMPLETADA), fechaSolicitud, fechaAsignacion, cliente*, especialidadRequerida*, tecnicoAsignado, diagnostico
* = obligatorio/único
Relaciones JPA: @ManyToOne (Tecnico->Especialidad, Solicitud->Cliente, Solicitud->Especialidad, Solicitud->Tecnico nullable)
```

---

### 2. Estructura base del proyecto Spring Boot

**2.1 Proyecto generado:** Spring Initializr (https://start.spring.io) tipo `maven-project`, Java 21, Spring Boot 4.0.0, packaging jar, groupId `com.servicehub`, artifactId `servicehub`.

**2.2 Dependencias (pom.xml):**
- `spring-boot-starter-webmvc` (API REST)
- `spring-boot-starter-data-jpa` (persistencia)
- `spring-boot-starter-validation` (validación DTO)
- `spring-boot-h2console` + `com.h2database:h2` (BD memoria)
- `lombok` ( boilerplate)
- `spring-boot-devtools` (recarga)
- `spring-boot-starter-webmvc-test`, `data-jpa-test`, `validation-test` (tests)

**2.3 Organización del código (IoC):**
```
com.servicehub
├── ServiceHubApplication.java (@SpringBootApplication)
├── config/DataInitializer.java (CommandLineRunner carga 4 especialidades)
├── controller/ (ClienteController, TecnicoController, SolicitudController, EspecialidadController) -> @RestController
├── service/ (ClienteService, TecnicoService, SolicitudService) -> @Service
├── repository/ (ClienteRepository, TecnicoRepository, SolicitudRepository, EspecialidadRepository) -> JpaRepository
├── model/ (Cliente, Tecnico, Especialidad, SolicitudServicio + enums EstadoSolicitud, Prioridad, EstadoTecnico) -> @Entity
├── dto/ (ClienteDTO, TecnicoDTO, SolicitudDTO.CreateRequest/Response/AsignacionRequest) -> validación
└── exception/ (ResourceNotFoundException, GlobalExceptionHandler @RestControllerAdvice)
```
Configuración: `src/main/resources/application.properties` -> `server.port=8080`, `spring.datasource.url=jdbc:h2:mem:servicehub_db`, `spring.jpa.hibernate.ddl-auto=update`, `spring.h2.console.enabled=true` (`/h2-console`).

---

### 3. Modelo de dominio

Clases anotadas `@Entity @Table` con Lombok `@Getter @Setter @Builder`. Atributos representativos y validaciones JPA `nullable=false, unique=true`.

**Ejemplo Cliente.java:**
```java
@Entity @Table(name="clientes")
public class Cliente {
  @Id @GeneratedValue Long id;
  @Column(nullable=false) String nombre, apellido;
  @Column(unique=true) String dni, email;
  String distrito; // criterio ubicación
}
```

**Ejemplo SolicitudServicio.java:**
```java
@Entity @Table(name="solicitudes")
public class SolicitudServicio {
  @Id @GeneratedValue Long id;
  String titulo, descripcion, distrito;
  @Enumerated Prioridad prioridad; @Enumerated EstadoSolicitud estado;
  LocalDateTime fechaSolicitud; // @PrePersist now()
  @ManyToOne Cliente cliente; @ManyToOne Especialidad especialidadRequerida;
  @ManyToOne Tecnico tecnicoAsignado; // nullable hasta asignar
}
```

Relaciones: `Tecnico N:1 Especialidad`, `Solicitud N:1 Cliente`, `Solicitud N:1 EspecialidadRequerida`, `Solicitud N:1 Tecnico`. Permite filtrar técnicos por especialidad y asignar por distrito.

---

### 4. Creación de endpoints y controladores

Se implementaron **8 endpoints RESTful** (mínimo exigido 2) con verbos adecuados y DTOs validados:

| # | Método | URL | Descripción | Entrada | Salida | Estado |
|---|--------|-----|-------------|---------|--------|--------|
| 1 | GET | /api/especialidades | Listar especialidades | - | [Especialidad] | 200 |
| 2 | POST | /api/clientes | Registrar cliente | ClienteDTO @Valid | ClienteDTO | 201 |
| 3 | GET | /api/clientes | Listar clientes | - | [ClienteDTO] | 200 |
| 4 | POST | /api/tecnicos | Registrar técnico | TecnicoDTO @Valid | TecnicoDTO | 201 |
| 5 | GET | /api/tecnicos/disponibles | Técnicos DISPONIBLE | - | [TecnicoDTO] | 200 |
| 6 | POST | /api/solicitudes | Crear solicitud | SolicitudDTO.CreateRequest @Valid | Response | 201 |
| 7 | GET | /api/solicitudes | Listar solicitudes | - | [Response] | 200 |
| 8 | POST | /api/solicitudes/{id}/asignar-auto | Asignación automática | - | Response ASIGNADA | 200 |
| 9 | POST | /api/solicitudes/{id}/asignar | Asignación manual | {tecnicoId} | Response | 200 |

**Ejemplo POST /api/solicitudes (INFORMATICA):**
```json
{
  "titulo": "Reparación laptop no enciende",
  "descripcion": "Laptop Dell Inspiron no enciende, posible falla de placa madre",
  "direccionServicio": "Av. Lima 123", "distrito": "Lima",
  "prioridad": "ALTA", "clienteId": 1, "especialidadRequeridaId": 1
}
```
Respuesta 201 incluye `estado: SOLICITADA`, `fechaSolicitud`, `especialidadNombre: INFORMATICA`.

---

### 5. Aplicación de Inversión de Control (IoC) y Dependency Injection

Spring gestiona el ciclo de vida vía `@SpringBootApplication` (component scan).

- **Controllers** (`@RestController @RequiredArgsConstructor`) declaran `private final ClienteService clienteService;` sin `new`.
- **Services** (`@Service @RequiredArgsConstructor`) declaran `private final ClienteRepository clienteRepository;`
- **Repositories** (`interface extends JpaRepository`) son beans generados por Spring Data JPA.

Spring inyecta por **constructor** (recomendado) en tiempo de arranque. Ejemplo `SolicitudService` recibe 4 repositories por IoC y delega persistencia sin acoplamiento. Esto permite testear con `@Mock` sin BD real.

---

### 6. Uso de Test-Driven Development (TDD)

**Metodología:** Ciclo Red -> Green -> Refactor documentado en `src/test/java/com/servicehub/service/SolicitudServiceTest.java`.

- **Qué se probó primero (Red):** Se escribieron tests fallidos antes de implementar lógica:
  - `crearSolicitud_debeAsignarEstadoSolicitada()` -> esperaba estado SOLICITADA.
  - `crearSolicitud_conClienteInexistente_debeLanzarExcepcion()` -> validación entrada.
  - `asignarAutomaticamente_debePriorizarDistritoYCalificacion()` -> criterio ubicación + calificación.
  - `asignarAutomaticamente_sinTecnicosDebeFallar()` y `asignarManualmente_especialidadNoCoincideDebeFallar()`.

- **Cómo influyó (Green):** La implementación mínima en `SolicitudService.crear()` y `asignarAutomaticamente()` se codificó solo para pasar los tests (filtrar por `findByEspecialidadIdAndDistritoAndEstado`, ordenar por `calificacion`, cambiar estado a ASIGNADA y técnico a OCUPADO).

- **Refactor:** Se extrajo método privado `asignarTecnico()` y se mejoraron mensajes de error (`GlobalExceptionHandler`).

**Evidencia:** `.\mvnw test` -> `Tests run: 9, Failures: 0, Errors: 0` (3 ClienteService + 5 SolicitudService + 1 contextLoads). Tests usan `JUnit5 + Mockito` con `@ExtendWith(MockitoExtension.class) + @Mock + @InjectMocks`, aislando la capa Service (punto 6 rúbrica).

**Validación de entradas:** Tests de `MethodArgumentNotValidException` (DTO `@NotBlank @Email`) y duplicados DNI/email en `ClienteServiceTest`.

---

### 7. Herramientas de prueba de API REST

**Postman:** Se probaron todos los endpoints con colección `ServiceHub.postman_collection.json`.

- `POST /api/clientes` -> 201 Created, `POST` con email inválido -> 400 con `details: {email: Email inválido}`.
- `POST /api/tecnicos` (INFORMATICA, Lima) -> 201.
- `POST /api/solicitudes` -> 201 `SOLICITADA`.
- `POST /api/solicitudes/1/asignar-auto` -> 200 `ASIGNADA` con `tecnicoNombre: Carlos Tech` (priorizó mismo distrito Lima sobre Arequipa aunque tenía mejor nota).
- `GET /api/solicitudes` -> 200 lista.

*Evidencias para PDF:* Capturas de Postman mostrando request/response y consola con `BUILD SUCCESS` + H2 console (`http://localhost:8080/h2-console`, JDBC `jdbc:h2:mem:servicehub_db`, user `sa`).

---

### 8. Documentación técnica preliminar

**8.1 Tabla de endpoints:** Ver sección 4.

**8.2 Diagrama de arquitectura inicial (cliente – API – BD en memoria):**

```
[ CLIENTE ]  (Postman - simula frontend, en fase final Angular)
   │  Peticiones HTTP/JSON (GET, POST)  Códigos 200, 201, 400, 404, 409
   ▼
[ CAPA PRESENTACIÓN - Controllers REST ]  ← DTOs (@Valid, no expone Entity)
   │  Inyección Dependencias (constructor)
   ▼
[ CAPA NEGOCIO - Services @Service ]  ← Lógica + validaciones + TDD (JUnit/Mockito)
   │  Interfaces JPA
   ▼
[ CAPA DATOS - Repositories JpaRepository ]  ← CRUD auto, sin SQL manual
   │  SQL autogenerado por Hibernate
   ▼
[ BD EN MEMORIA H2 - jdbc:h2:mem:servicehub_db ]  ← ddl-auto=update, se crea/destruye al ejecutar
```

**Descripción capas:** Ver tu texto ya validado (N-Tier). Cliente envía JSON, Controller extrae vía DTO y delega a Service, Service valida criterios (especialidad/ubicación/disponibilidad) y usa Repository para persistir entidades `Cliente/Tecnico/SolicitudServicio`, H2 almacena tablas temporalmente ideal para APF1 sin motor externo.

---

### Conclusiones iniciales

Se logró API REST funcional para ServiceHub con 4 entidades, 9 endpoints, IoC y TDD. Los criterios de asignación (especialidad + disponibilidad + ubicación + calificación) validan la investigación requerida. El uso de H2 y Postman permitió iteración ágil. Próxima fase: añadir JWT/Roles, estados EN_PROCESO/COMPLETADA, evidencias y frontend Angular, manteniendo la arquitectura N-Tier.

### Evidencias de código y pruebas
- Repositorio: `C:\Users\chave\Documents\proyecto` (ServiceHubApplication.java, pom.xml)
- Test: `.\mvnw test` -> 9 passed
- Postman: colección adjunta + capturas (a incluir en PDF)

---
*Documento preparado para exportar a PDF 5-6 páginas. Reemplazar [Nombres] en portada y añadir capturas antes de entregar a UTP+class junto al .zip del proyecto.*
