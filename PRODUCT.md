# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary: coordinador / administrador** de una empresa de servicios técnicos. Trabaja en escritorio durante toda la jornada: recibe solicitudes, asigna técnicos (manual o automáticamente), reasigna, aprueba cuentas de técnicos nuevos y vigila la carga de trabajo.
- **Secondary: técnico** — ve sus solicitudes asignadas, registra diagnóstico y completa trabajos. Vista reducida.
- **Secondary: cliente** — crea solicitudes, sube foto de la avería y sigue su estado. Vista reducida (no ve el directorio de clientes).

## Product Purpose

ServiceHub coordina el ciclo de vida de solicitudes de servicio técnico: `SOLICITADA → ASIGNADA → EN_PROCESO → COMPLETADA` (o `CANCELADA`). Éxito = ninguna solicitud se queda sin técnico, el admin entiende el estado de la operación de un vistazo y cada transición se ejecuta en pocos clics.

## Positioning

Asignación por distrito y calificación (automática o manual) con reasignación transaccional, más un ciclo de vida por rol (admin / técnico / cliente) sobre una sola API.

## Operating Context

- Frontend Angular 21 (standalone components, signals) + Chart.js; backend Spring Boot con JWT y RBAC (ver `ENDPOINTS.md`).
- Interruptor de origen de datos: **Simulado** (mock local) o **Backend :8080**.
- Cambio de rol en sesión para probar permisos.
- Vista **Consola API** para probar cada endpoint documentado.

## Capabilities and Constraints

- Vistas: Login, Resumen, Solicitudes, Técnicos, Clientes, Especialidades, Consola API.
- Bajas lógicas (clientes/técnicos inactivos, solicitudes canceladas) y reactivación.
- Técnicos nuevos quedan `PENDIENTE` hasta aprobación del admin.
- Filtros por estado/distrito, rango de fechas y especialidad.
- Fotos de avería por solicitud.
- Toda la UI está en español.

## Brand Commitments

- Nombre: **ServiceHub**.
- `desing.md` (Soft Tactile UI System) es el punto de partida visual: **paleta y tipografía son vinculantes** (coral `#FF5738`, púrpura `#7952FC`, carbón `#111116`, canvas `#ECEEF2`, Plus Jakarta Sans). Layout y composición son libres.

## Evidence on Hand

- Datos simulados en `src/app/core/services/mock-data.ts`.
- No hay métricas reales, testimonios ni logo final; no inventarlos.

## Product Principles

1. La cola de solicitudes sin asignar es lo primero que el admin debe ver.
2. Cada estado del ciclo de vida es inconfundible y accionable desde donde aparece.
3. Los permisos por rol se reflejan ocultando, no deshabilitando sin explicación.
4. Modo simulado y modo backend se comportan igual; el usuario siempre sabe en cuál está.
