-- =============================================================================
-- Migración: Coordenadas abstractas (x/y 0..100) -> WGS84 reales (lat/lng)
-- Base de datos destino: MySQL 8+ (servicehub_db)
-- Fórmula de conversión:
--   lat = -12.045 - (y / 100.0) * 0.126
--   lng = -77.088 + (x / 100.0) * 0.13
--
-- Cómo aplicar:
--   mysql -u root -p servicehub_db < backend/docs/migrations/V2026_01_coords_to_lat_lng.sql
-- =============================================================================

START TRANSACTION;

-- 1. Tabla tecnicos
ALTER TABLE tecnicos
    ADD COLUMN latitud DOUBLE NULL,
    ADD COLUMN longitud DOUBLE NULL;

UPDATE tecnicos
SET latitud  = ROUND(-12.045 - (COALESCE(coordy, 55.0) / 100.0) * 0.126, 6),
    longitud = ROUND(-77.088 + (COALESCE(coordx, 45.0) / 100.0) * 0.130, 6);

ALTER TABLE tecnicos
    DROP COLUMN coordx,
    DROP COLUMN coordy;

-- 2. Tabla clientes
ALTER TABLE clientes
    ADD COLUMN latitud DOUBLE NULL,
    ADD COLUMN longitud DOUBLE NULL;

UPDATE clientes
SET latitud  = ROUND(-12.045 - (COALESCE(coordy, 58.0) / 100.0) * 0.126, 6),
    longitud = ROUND(-77.088 + (COALESCE(coordx, 46.0) / 100.0) * 0.130, 6);

ALTER TABLE clientes
    DROP COLUMN coordx,
    DROP COLUMN coordy;

-- 3. Tabla solicitudes (destino del servicio)
ALTER TABLE solicitudes
    ADD COLUMN latitud_servicio DOUBLE NULL,
    ADD COLUMN longitud_servicio DOUBLE NULL;

UPDATE solicitudes s
JOIN clientes c ON c.id = s.cliente_id
SET s.latitud_servicio  = COALESCE(c.latitud, -12.1244),
    s.longitud_servicio = COALESCE(c.longitud, -77.0295);

-- 4. Tabla solicitud_tracking
ALTER TABLE solicitud_tracking
    ADD COLUMN cliente_lat DOUBLE NULL,
    ADD COLUMN cliente_lng DOUBLE NULL,
    ADD COLUMN pro_lat DOUBLE NULL,
    ADD COLUMN pro_lng DOUBLE NULL;

UPDATE solicitud_tracking
SET cliente_lat = ROUND(-12.045 - (COALESCE(coord_clientey, 63.0) / 100.0) * 0.126, 6),
    cliente_lng = ROUND(-77.088 + (COALESCE(coord_clientex, 45.0) / 100.0) * 0.130, 6),
    pro_lat     = ROUND(-12.045 - (COALESCE(coord_proy, 58.0) / 100.0) * 0.126, 6),
    pro_lng     = ROUND(-77.088 + (COALESCE(coord_prox, 42.0) / 100.0) * 0.130, 6);

ALTER TABLE solicitud_tracking
    DROP COLUMN coord_clientex,
    DROP COLUMN coord_clientey,
    DROP COLUMN coord_prox,
    DROP COLUMN coord_proy;

COMMIT;
