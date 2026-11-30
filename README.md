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

## 🏗️ Arquitectura y Diagramas de Estados

| Capa | Tecnologías |
| :--- | :--- |
| **Frontend (PWA + SSR)** | Angular 21 (Standalone + Signals + SSR), Stores por dominio (`Auth`, `Catalog`, `Contracts`, `Chat`, `Wallet`, `Admin`, `Notifications`), i18n ES/EN, WCAG 2.1 AA (`@angular/cdk/a11y`), Service Worker + Web Push, Chart.js, Leaflet |
| **Backend** | Java 21, Spring Boot 4.0.8, Spring Data JPA, Flyway (`V1`–`V12`), Spring Security + JWT, WebSocket STOMP, Actuator + `X-Correlation-Id`, Apache POI (`.xlsx`) y OpenPDF (`.pdf`) |
| **Base de Datos y Storage** | MySQL 8.4 (producción / Docker Compose), H2 (memoria / tests), almacenamiento local o S3/R2 con URLs firmadas privadas |
| **Calidad y CI/CD** | JUnit 5 + JaCoCo (`>= 70%` en servicios), Vitest 4, Playwright E2E, ESLint + Prettier, Docker multi-stage no-root y GitHub Actions |

### Diagrama de Arquitectura General

```mermaid
flowchart LR
  subgraph Client["Navegador / PWA Instalable"]
    UI["Angular 21 SSR + Signals\n(i18n ES/EN · WCAG 2.1 AA)"]
    SW["Service Worker (sw.js)\nApp Shell + Web Push"]
  end

  subgraph API["Backend Spring Boot 4 (Java 21)"]
    SEC["CorrelationIdFilter + SecurityConfig\n(JWT Stateless + RBAC)"]
    REST["Controladores REST (@Valid)\n+ STOMP WebSocket (/ws)"]
    SVC["Servicios Transaccionales\n(Negociación · Agenda · Escrow · Analítica)"]
    ACT["Actuator (/actuator/health)"]
  end

  subgraph Infra["Persistencia e Integraciones"]
    DB[("MySQL 8.4 / H2\nFlyway V1..V12")]
    S3[("Storage Público y Privado\nURLs Firmadas Corta Duración")]
    EXT["Proveedores Externos\nCulqi · SMTP · VAPID · WhatsApp · RENIEC Stub"]
  end

  UI <-->|"HTTPS REST + WSS"| SEC
  SW <-->|"Push / Offline Cache"| UI
  SEC --> REST
  SEC --> ACT
  REST --> SVC
  SVC --> DB
  SVC --> S3
  SVC --> EXT
```

### Máquina de Estados del Contrato (`SolicitudServicio`)

```mermaid
stateDiagram-v2
  [*] --> SOLICITADA: "Solicitud directa o abierta (Top N)"
  SOLICITADA --> NEGOCIACION: "Contraoferta dentro de rango y turno"
  SOLICITADA --> ASIGNADA: "Contraparte acepta oferta inicial"
  SOLICITADA --> CANCELADA: "Rechazo / Cancelación sin penalidad"
  NEGOCIACION --> NEGOCIACION: "Contraoferta alternada (<= maxContraofertas)"
  NEGOCIACION --> SOLICITADA: "Oferta expira (@Scheduled)"
  NEGOCIACION --> ASIGNADA: "Contraparte confirma explícitamente ofertaId vigente"
  NEGOCIACION --> CANCELADA: "Rechazar y cerrar (sin penalidad)"
  ASIGNADA --> EN_CAMINO: "Técnico inicia ruta GPS"
  ASIGNADA --> CANCELADA: "Cancelación según ventana horaria"
  EN_CAMINO --> EN_PROCESO: "Llegada (< 50 m) + PIN 4 dígitos"
  EN_CAMINO --> CANCELADA: "Cancelación tardía / No-show"
  EN_PROCESO --> COMPLETADA: "Checklist y trabajo finalizado"
  COMPLETADA --> PAGADA: "Pago retenido en Escrow"
  COMPLETADA --> EN_DISPUTA: "Apertura de disputa"
  PAGADA --> CALIFICADA: "Reseña publicada y liberación de fondos"
  PAGADA --> EN_DISPUTA: "Disputa dentro de ventana de protección"
  EN_DISPUTA --> COMPLETADA: "Resolución a favor técnico / parcial"
  EN_DISPUTA --> CANCELADA: "Reembolso total al cliente"
  CALIFICADA --> [*]
  CANCELADA --> [*]
```

### Máquina de Estados de la Negociación Bilateral (`OfertaNegociacion`)

```mermaid
stateDiagram-v2
  [*] --> PENDIENTE: "Parte A propone monto (Ronda 0..N)"
  PENDIENTE --> REEMPLAZADA: "Parte B envía contraoferta (turno alternado)"
  PENDIENTE --> ACEPTADA: "Parte B acepta explícitamente ofertaId vigente (cierra precio)"
  PENDIENTE --> RECHAZADA: "Parte B rechaza y cierra negociación (solicitud -> CANCELADA)"
  PENDIENTE --> EXPIRADA: "Vence vigenciaOfertaMinutos (@Scheduled, solicitud -> SOLICITADA)"
  REEMPLAZADA --> [*]
  ACEPTADA --> [*]
  RECHAZADA --> [*]
  EXPIRADA --> [*]
```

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

El perfil por defecto es **`dev`** (MySQL local). También existen los perfiles **`h2`** (en memoria, sin instalar MySQL) y **`prod`** (producción endurecida sin valores por defecto para secretos).

> [!IMPORTANT]
> **Rotación obligatoria de `JWT_SECRET`:** La clave JWT de desarrollo anterior fue eliminada del repositorio y debe considerarse comprometida. Antes de desplegar en producción, genera una nueva clave aleatoria de al menos 256 bits:
> ```bash
> openssl rand -base64 32
> ```

#### Opción A: Desarrollo con MySQL local (perfil `dev`, por defecto)
1. Asegúrate de tener MySQL corriendo en el puerto `3306`.
2. Copia `backend/secrets.properties.example` como `backend/secrets.properties` (o `.env.example` como `.env`) y configura tus credenciales:
   ```properties
   DB_USERNAME=root
   DB_PASSWORD=tu_password_aqui
   JWT_SECRET=tu_clave_base64_de_256_bits
   ```
3. **Migraciones de esquema con Flyway:** El esquema se gestiona con Flyway (`backend/src/main/resources/db/migration/V1__baseline.sql`, `V2__...`, etc.) y `spring.jpa.hibernate.ddl-auto=validate` en todos los entornos (`dev`, `h2` y `prod`).
   - En una base nueva, Flyway aplica todas las migraciones automáticamente al arrancar.
   - Si migras una base MySQL **ya existente** (con tablas creadas previamente por Hibernate), aplica primero el script [V2026_01_coords_to_lat_lng.sql](backend/docs/migrations/V2026_01_coords_to_lat_lng.sql) si aún tenía `coordX/coordY`, y arranca una vez con `FLYWAY_BASELINE_ON_MIGRATE=true` (en `dev` viene activo por defecto) para que Flyway registre la línea base `V1` en `flyway_schema_history` y aplique a partir de `V2`:
     ```bash
     FLYWAY_BASELINE_ON_MIGRATE=true ./mvnw spring-boot:run
     ```
     En producción, tras el primer arranque exitoso con línea base, vuelve a dejar `FLYWAY_BASELINE_ON_MIGRATE=false`.
4. Inicia el servidor:
   ```powershell
   cd backend
   .\mvnw.cmd spring-boot:run
   ```
   *(En Linux/macOS usa `./mvnw spring-boot:run`. La base de datos `servicehub_db` se creará automáticamente).*

#### Opción B: Desarrollo con H2 en memoria (sin instalar MySQL)
```powershell
cd backend
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=h2"
```
- **Consola H2 (solo `dev`/`h2`):** `http://localhost:8080/h2-console`
- **JDBC URL:** `jdbc:h2:mem:servicehub_db` | **Usuario:** `sa` | **Contraseña:** *(vacía)*

#### Opción C: Producción (perfil `prod`)
En `prod`, la aplicación **no arranca** si falta alguna variable crítica o si `CORS_ALLOWED_ORIGINS` contiene comodines (`*`). Variables obligatorias (ver `.env.example`):
- `SPRING_PROFILES_ACTIVE=prod`
- `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`
- `JWT_SECRET` (mínimo 256 bits)
- `CORS_ALLOWED_ORIGINS` (lista separada por comas, ej. `https://app.servicehub.pe`)
- `FRONTEND_URL` (ej. `https://app.servicehub.pe`)
- Opcionales para correo SMTP de recuperación: `MAIL_ENABLED=true`, `MAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`

> En `dev`/`h2`, el correo de recuperación de contraseña usa `LogEmailService` e imprime el enlace `${FRONTEND_URL}/restablecer?token=...` directamente en los logs del backend para probar el flujo sin SMTP.

### 3. Ejecutar el Frontend

En otra terminal:

```bash
cd frontend
npm install
npm start
```

- Con `npm start`, la aplicación queda disponible en **`http://localhost:4200`** (usa `src/environments/environment.ts`).
- El build de producción (`npm run build`) reemplaza automáticamente el entorno por `src/environments/environment.prod.ts` (donde se configuran `apiUrl`, `wsUrl`, `mapTilesUrl` y `geocodingProvider`).
- Los mapas usan **Leaflet + OpenStreetMap** con carga dinámica compatible con SSR, geocodificación con **Nominatim** (o Google Geocoding API seleccionable por entorno) y seguimiento GPS real del técnico (`watchPosition` con consentimiento explícito).

---

## 💰 Pagos Escrow, Retiros y Facturación

- **Escrow con Culqi (`PaymentGateway`):** El pago del cliente se tokeniza en el navegador (el backend nunca recibe ni almacena números de tarjeta), crea un cargo idempotente (`idempotencyKey`) y retiene los fondos (`AUTORIZADO`). Los fondos se liberan a la billetera del técnico únicamente cuando el cliente confirma el servicio o cuando vence el plazo configurable sin disputa (`@Scheduled`), además de soportar webhook firmado (`POST /api/pagos/webhook`) y reembolsos totales/parciales por `ADMIN`.
- **Retiros reales de billetera:** Las cuentas bancarias/CCI de los técnicos se almacenan cifradas con **AES-GCM** (`BANK_ACCOUNT_ENCRYPTION_KEY`) validando coincidencia de DNI del titular y exponiendo solo los últimos 4 dígitos. Cada solicitud reserva saldo inmediatamente bajo bloqueo pesimista (`PESSIMISTIC_WRITE`) para evitar retiros concurrentes duplicados. El panel `ADMIN` permite aprobar, rechazar (devuelve saldo), marcar como pagado con número de operación y exportar el lote a CSV.
- **Comprobantes PDF y facturación SUNAT (`ElectronicInvoiceProvider`):**
  - Cada servicio pagado genera un comprobante PDF correlativo (`SH01-...`) con OpenPDF, descargable por cliente y técnico, y una factura de comisión (`FC01-...`) al técnico con desglose de base imponible + IGV (18%), además del reporte mensual descargable en CSV para `ADMIN`.
  - **Aviso legal importante:** El PDF autogenerado por ServiceHub es un comprobante interno de respaldo y **NO tiene validez tributaria ante SUNAT**. Para emitir boletas o facturas electrónicas válidas (CPE), implementa un proveedor productivo de `ElectronicInvoiceProvider` conectado a un PSE autorizado (por ejemplo **Nubefact**).
- **Almacenamiento seguro de archivos (`FileStorageService`):** Implementación local en `dev`/`h2` y S3-compatible (AWS S3 o Cloudflare R2 con firma SigV4) en `prod`. Separa prefijos `public/` (avatares, portafolio) y `private/` (DNI, evidencias de disputas, fotos de averías) servidos solo por URL prefirmada (5–15 min). Valida tipo real por magic bytes, tamaño máximo, nombres UUID aleatorios, elimina metadatos EXIF/GPS y redimensiona/comprime con miniaturas. `/uploads/**` queda deshabilitado en `prod`.
- **Notificaciones externas (`NotificationChannel`):** Canales configurables de Correo (`EmailService`), Web Push (VAPID) y WhatsApp Cloud API con preferencias por usuario (`PreferenciaNotificacion` en perfiles cliente y técnico), despacho `@Async` con reintentos y registro de entregas (`notificacion_entregas`).
- **Cancelaciones, penalidades y no-show:** Ventanas editables desde Admin (por defecto gratis >= 2 h, 50 % entre 2 h y 30 min, 100 % < 30 min o `EN_CAMINO`) con vista previa de cargo/reembolso antes de confirmar, no-show del técnico con strikes y suspensión automática, y no-show del cliente con verificación GPS (< 100 m) y tarifa de visita.
- **Disputas completas (`DisputaService`):** Plazo configurable (48 h tras completar), estados `ABIERTA → EN_REVISION → RESUELTA` que congelan la liberación del escrow, evidencias privadas de ambas partes, línea de tiempo, chat de solo texto, resolución financiera (`FAVOR_CLIENTE`, `FAVOR_TECNICO`, `PARCIAL`) y tabla de métricas de reincidencia por técnico en Admin.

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

### Backend (JUnit 5 + Spring Boot Test + Cobertura JaCoCo >= 70%)
```powershell
cd backend
.\mvnw.cmd test
```
Ejecuta las 70 suites unitarias y de integración (verificación OTP y documentos privados firmados, privacidad Ley N° 29733, negociación bilateral con concurrencia optimista/pesimista, asignación multi-técnico y agenda con solapamiento, métricas y exportaciones Excel/PDF, preferencia de idioma y seguridad de Actuator) y verifica automáticamente la cobertura mínima de `70%` en servicios (`target/site/jacoco/index.html`).

### Frontend (ESLint + SSR Build + Vitest + Playwright E2E)
```bash
cd frontend
npx ng lint
npm run build
npx ng test --watch=false
npm run e2e
```

### Despliegue Completo con Docker Compose (MySQL 8.4 + Backend + Frontend SSR)
```bash
cp .env.example .env
# Define MYSQL_PASSWORD, MYSQL_ROOT_PASSWORD, JWT_SECRET y BANK_ACCOUNT_ENCRYPTION_KEY en .env
docker compose up --build -d
```
- **Frontend SSR + PWA:** `http://localhost:4000`
- **Backend API + Healthcheck:** `http://localhost:8080/actuator/health`

---

## 📚 Documentación Adicional

- **Documentación del Backend:** [backend/README.md](backend/README.md)
- **Catálogo de Endpoints y RBAC:** [backend/ENDPOINTS.md](backend/ENDPOINTS.md)
- **Colección de Postman:** [backend/ServiceHub.postman_collection.json](backend/ServiceHub.postman_collection.json)
