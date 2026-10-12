# ServiceHub – Plataforma Web para Gestión de Servicios Técnicos a Domicilio
Una solución integral para la coordinación eficiente de servicios técnicos basados en especialidad y ubicación.

![Java](https://img.shields.io/badge/Java%2021-ED8B00?style=flat&logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring%20Boot%204-6DB33F?style=flat&logo=springboot&logoColor=white)
![Spring Security](https://img.shields.io/badge/Spring%20Security-6DB33F?style=flat&logo=springsecurity&logoColor=white)
![JWT](https://img.shields.io/badge/JWT-000000?style=flat&logo=jsonwebtokens&logoColor=white)
![Maven](https://img.shields.io/badge/Maven-C71A36?style=flat&logo=apachemaven&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-4479A1?style=flat&logo=mysql&logoColor=white)
![H2 Database](https://img.shields.io/badge/H2%20Database-003545?style=flat&logo=h2&logoColor=white)
![Postman](https://img.shields.io/badge/Postman-FF6C37?style=flat&logo=postman&logoColor=white)

---

## 📌 Descripción del Proyecto
ServiceHub automatiza la asignación y gestión integral de solicitudes de servicio técnico a domicilio. En esta segunda fase (**Avance de Portafolio 2 - APF2**), se consolida la arquitectura backend integrando:
1. **Persistencia relacional** con Spring Data JPA y consultas avanzadas **JPQL** (`@Query`).
2. **Atomicidad transaccional** (`@Transactional`) con demostración de rollback ante fallos.
3. **Seguridad y Control de Acceso (RBAC)** con Spring Security, JWT (Stateless) y `@PreAuthorize`.
4. **Baja lógica (Soft Delete)** preservando la integridad referencial histórica.

---

## 🚀 Guía de Ejecución Rápida

La aplicación soporta dos perfiles de persistencia: **MySQL** (producción/local) y **H2** (en memoria para desarrollo y sustentación sin depender de MySQL instalado).

### Opción A: Ejecutar con Base de Datos en Memoria (H2)
Ideal para pruebas rápidas y demostraciones sin configurar MySQL:
```powershell
# En PowerShell (Windows):
$env:SPRING_PROFILES_ACTIVE="h2"
.\mvnw.cmd spring-boot:run
```
- **Consola H2 Web:** `http://localhost:8080/h2-console`
- **JDBC URL:** `jdbc:h2:mem:servicehub_db`
- **Usuario:** `sa` | **Password:** *(en blanco)*

### Opción B: Ejecutar con MySQL Local
Por defecto, la aplicación arranca con el perfil `mysql`.

1. Asegúrate de tener tu servidor MySQL activo en el puerto `3306`.
2. Para configurar tu contraseña de forma segura sin modificar el repositorio, crea en la raíz del proyecto un archivo llamado `secrets.properties` (ignorado por Git):
   ```properties
   DB_USERNAME=root
   DB_PASSWORD=tu_password_aqui
   ```
3. Ejecuta la aplicación:
   ```powershell
   .\mvnw.cmd spring-boot:run
   ```
   *(La base de datos `servicehub_db` se creará automáticamente si no existe).*

---

## 👥 Usuarios Semilla Precargados (Demostración)

Al inicializar la aplicación ([DataInitializer.java](src/main/java/com/servicehub/config/DataInitializer.java)), se precargan de forma idempotente:

| Usuario | Contraseña | Rol | Descripción de Permisos |
| :--- | :--- | :--- | :--- |
| `admin` | `admin123` | `ADMIN` | Control total, reasignar solicitudes, crear técnicos, baja lógica. |
| `tecnico` | `tecnico123` | `TECNICO` | Carlos Soto (DNI 10203040), calif. 4.9. Diagnosticar y completar solicitudes. |
| `cliente` | `cliente123` | `CLIENTE` | Roberto Gómez (DNI 88776655). Crear solicitudes, historial propio. |

---

## 🧪 Pruebas Automatizadas y Colección Postman

### Ejecución de Tests Unitarios y de Integración
```powershell
.\mvnw.cmd test
```
- Incluye **37 pruebas unitarias y de integración** pasando al 100%:
  - Autenticación JWT, registro, login y usernames sanitizados ([AuthServiceTest.java](src/test/java/com/servicehub/service/AuthServiceTest.java)).
  - Ciclo de vida y aprobación de técnicos ([TecnicoServiceTest.java](src/test/java/com/servicehub/service/TecnicoServiceTest.java)).
  - Clientes y reglas de negocio ([ClienteServiceTest.java](src/test/java/com/servicehub/service/ClienteServiceTest.java)).
  - Solicitudes, filtros JPQL y fotografías ([SolicitudServiceTest.java](src/test/java/com/servicehub/service/SolicitudServiceTest.java)).
  - Atomicidad transaccional con Rollback demostrable ([TransaccionRollbackIntegrationTest.java](src/test/java/com/servicehub/service/TransaccionRollbackIntegrationTest.java)).

### Colección de Pruebas en Postman
- **Archivo de Colección:** [ServiceHub.postman_collection.json](ServiceHub.postman_collection.json) (Contiene **36 peticiones** organizadas en 8 carpetas: Setup, Auth con ciclo de aprobación 202/403/200, RBAC, Solicitudes, JPQL, Rollback y Baja Lógica).
- **Guía de Capturas y Evidencias:** [docs/Postman_Avance2.md](docs/Postman_Avance2.md).
- Al hacer Login en Postman, el token se autoguarda en las variables de colección `tokenAdmin`, `tokenTecnico` y `tokenCliente`.

---

## 📁 Estructura del Proyecto

```text
📁 src/main/java/com/servicehub/
├── 📁 config      -> Inicialización de datos (DataInitializer) y Seguridad (SecurityConfig)
├── 📁 controller  -> Controladores REST con @PreAuthorize (RBAC)
├── 📁 dto         -> DTOs validados con Jakarta Bean Validation (@NotBlank, @Valid)
├── 📁 exception   -> Manejador global de excepciones (GlobalExceptionHandler: 401, 403, 404, 409)
├── 📁 model       -> Entidades JPA (Cliente, Tecnico, SolicitudServicio, Especialidad, Usuario)
├── 📁 repository  -> Interfaces Spring Data JPA con consultas JPQL personalizadas (@Query)
├── 📁 security    -> Componentes JWT (JwtService, JwtAuthenticationFilter)
└── 📁 service     -> Servicios con reglas de negocio, @Transactional, Soft Delete y Rollback
```
