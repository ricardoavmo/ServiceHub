# ServiceHub – Plataforma Web para Gestión de Servicios Técnicos a Domicilio

**ServiceHub** es una plataforma web full-stack que conecta a clientes con técnicos y profesionales verificados para la contratación, seguimiento en tiempo real, ejecución y pago de servicios técnicos a domicilio (electricidad, gasfitería, informática, redes, hardware, soporte de software, soldadura, entre otros).

![Angular](https://img.shields.io/badge/Angular%2021-DD0031?style=flat&logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript%205.9-3178C6?style=flat&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS%204-06B6D4?style=flat&logo=tailwindcss&logoColor=white)
![Java](https://img.shields.io/badge/Java%2021-ED8B00?style=flat&logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring%20Boot%204-6DB33F?style=flat&logo=springboot&logoColor=white)
![Spring Security](https://img.shields.io/badge/Spring%20Security%20%2B%20JWT-6DB33F?style=flat&logo=springsecurity&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-4479A1?style=flat&logo=mysql&logoColor=white)
![H2 Database](https://img.shields.io/badge/H2%20Database-003545?style=flat&logo=h2&logoColor=white)

---

## ✨ Funcionalidades Principales

### 👤 Cliente (`CLIENTE`)
- **Catálogo de profesionales:** Búsqueda y filtrado por especialidad, ciudad/distrito, disponibilidad y calificación, con visualización en mapa interactivo.
- **Perfil público del técnico:** Consulta de experiencia, tarifa base, zonas de cobertura, portafolio de trabajos realizados y reseñas de otros clientes.
- **Solicitudes de servicio:** Creación de solicitudes con descripción de la avería, fotos adjuntas, programación de fecha/hora y presupuesto propuesto.
- **Seguimiento y comunicación:** Tracking en tiempo real y chat integrado por contrato mediante WebSockets.
- **Ejecución, pago y calificación:** Código de verificación de llegada del técnico, revisión de diagnóstico y materiales, pago dinámico con comprobante y registro de reseña.
- **Favoritos y perfil:** Lista de técnicos favoritos y edición de datos personales.

### 🛠️ Técnico / Profesional (`TECNICO`)
- **Registro y verificación:** Postulación con validación documental y aprobación administrativa antes de activar el perfil.
- **Gestión de solicitudes:** Recepción, aceptación y control del ciclo completo del servicio.
- **Flujo de ejecución en campo:** Actualización de ruta, validación de llegada y código de seguridad, registro de diagnóstico técnico y detalle de materiales adicionales.
- **Billetera:** Visualización de ingresos acumulados, comisiones e historial de movimientos.
- **Perfil y portafolio:** Edición de perfil profesional, tarifa base, disponibilidad, distritos de cobertura y galería de trabajos.

### 🛡️ Administrador (`ADMIN`)
- **Panel de control y reportes:** Métricas generales de operación, contratos y actividad de la plataforma.
- **Validación de técnicos:** Revisión, aprobación o rechazo de solicitudes de registro de profesionales.
- **Gestión de usuarios y contratos:** Administración de clientes, técnicos (baja lógica / reactivación) y supervisión/reasignación transaccional de solicitudes.
- **Configuración de plataforma:** Gestión CRUD de ciudades, distritos de cobertura, especialidades, porcentaje de comisión y políticas de servicio.

---

## 🏗️ Arquitectura y Stack Tecnológico

| Capa | Tecnologías |
| :--- | :--- |
| **Frontend** | Angular 21 (Standalone Components), TypeScript 5.9, Angular Material & CDK, Tailwind CSS 4, RxJS, Vitest 4 |
| **Backend** | Java 21, Spring Boot 4.0.8, Spring WebMVC, Spring Data JPA, Spring Security, Spring WebSocket, Lombok |
| **Autenticación** | JWT Stateless (`jjwt 0.12.6`, HMAC-SHA256) y Control de Acceso Basado en Roles (`@PreAuthorize`) |
| **Base de Datos** | MySQL 8+ (perfil por defecto) y H2 en memoria (perfil alternativo para ejecución rápida y pruebas) |
| **Pruebas y API** | JUnit 5, Spring Boot Test, Vitest y colección de Postman |

---

## 📁 Estructura del Repositorio

```text
ServiceHub/
├── backend/                          # API REST + WebSocket en Spring Boot
│   ├── src/main/java/com/servicehub/
│   │   ├── config/                   # Seguridad, WebSocket, CORS y DataInitializer
│   │   ├── controller/               # Controladores REST (Auth, Solicitudes, Contratos, Chat, Billetera, Admin, etc.)
│   │   ├── dto/                      # Objetos de transferencia y validaciones
│   │   ├── exception/                # Manejo global de excepciones HTTP
│   │   ├── model/                    # Entidades JPA normalizadas
│   │   ├── repository/               # Repositorios Spring Data JPA y consultas JPQL
│   │   ├── security/                 # Filtro y servicio JWT
│   │   └── service/                  # Lógica de negocio, transacciones y soft delete
│   ├── src/test/                     # Pruebas unitarias, de integración E2E y rollback
│   ├── ENDPOINTS.md                  # Documentación técnica de endpoints y matriz RBAC
│   ├── ServiceHub.postman_collection.json
│   └── secrets.properties.example    # Plantilla de credenciales locales
│
└── frontend/                         # Aplicación SPA en Angular 21
    └── src/app/
        ├── core/                     # Guards, interceptores JWT, modelos, reglas de contrato, API y WebSocket
        ├── features/
        │   ├── auth/                 # Login y registro (Cliente / Técnico)
        │   ├── client/               # Catálogo, detalle de técnico, solicitudes, contratos, favoritos y perfil
        │   ├── pro/                  # Dashboard técnico, ejecución, billetera y editor de perfil
        │   └── admin/                # Dashboard, validación, usuarios, contratos, reportes y configuración
        └── shared/                   # Chat, mapa, badges, resumen de contrato, tarjeta de pago 3D y onboarding
```

---

## 🚀 Requisitos Previos

- **Java 21** (JDK 21)
- **Node.js 20+** y **npm**
- **MySQL 8+** *(opcional si ejecutas el backend con el perfil en memoria `h2`)*

---

## ⚙️ Instalación y Ejecución Local

### 1. Clonar el repositorio

```bash
git clone https://github.com/ricardoavmo/ServiceHub.git
cd ServiceHub
```

### 2. Ejecutar el Backend (`http://localhost:8080`)

#### Opción A: Con MySQL local (perfil por defecto)
1. Asegúrate de tener MySQL corriendo en el puerto `3306`.
2. Copia `backend/secrets.properties.example` como `backend/secrets.properties` y configura tus credenciales:
   ```properties
   DB_USERNAME=root
   DB_PASSWORD=tu_password_aqui
   ```
3. Inicia el servidor:
   ```powershell
   cd backend
   .\mvnw.cmd spring-boot:run
   ```
   *(En Linux/macOS usa `./mvnw spring-boot:run`. La base de datos `servicehub_db` se creará automáticamente).*

#### Opción B: Con H2 en memoria (sin instalar MySQL)
```powershell
cd backend
$env:SPRING_PROFILES_ACTIVE="h2"
.\mvnw.cmd spring-boot:run
```
- **Consola H2:** `http://localhost:8080/h2-console`
- **JDBC URL:** `jdbc:h2:mem:servicehub_db` | **Usuario:** `sa` | **Contraseña:** *(vacía)*

### 3. Ejecutar el Frontend

En otra terminal:

```bash
cd frontend
npm install
npm start
```

- Con `npm start`, la aplicación queda disponible en **`http://localhost:4200`**.
- También puedes usar `npm run dev` para levantarla en **`http://localhost:3000`**.
- Por defecto, el frontend apunta a `http://localhost:8080/api` y `ws://localhost:8080/ws` (configurable en `frontend/src/environments/environment.ts`).

---

## 👥 Usuarios de Demostración

Al iniciar el backend, `DataInitializer` precarga automáticamente ciudades, distritos, especialidades, profesionales de ejemplo, portafolio y las siguientes cuentas de prueba:

| Usuario | Contraseña | Rol | Descripción |
| :--- | :--- | :--- | :--- |
| `admin` | `admin123` | `ADMIN` | Administración global, validación de técnicos, configuración y reportes. |
| `tecnico` | `tecnico123` | `TECNICO` | Carlos Soto (Informática, calif. 4.9). Gestión y ejecución de servicios. |
| `cliente` | `cliente123` | `CLIENTE` | Roberto Gómez. Solicitud, seguimiento, pago y calificación de servicios. |

---

## 🧪 Pruebas Automatizadas

### Backend (JUnit 5 / Spring Boot Test)
```powershell
cd backend
.\mvnw.cmd test
```
Incluye pruebas unitarias y de integración de autenticación JWT, flujo primordial E2E, reglas de negocio de clientes/técnicos/solicitudes y atomicidad transaccional con rollback.

### Frontend (Vitest)
```bash
cd frontend
npm test
```

---

## 📚 Documentación Adicional

- **Documentación del Backend:** [backend/README.md](backend/README.md)
- **Catálogo de Endpoints y RBAC:** [backend/ENDPOINTS.md](backend/ENDPOINTS.md)
- **Colección de Postman:** [backend/ServiceHub.postman_collection.json](backend/ServiceHub.postman_collection.json)
