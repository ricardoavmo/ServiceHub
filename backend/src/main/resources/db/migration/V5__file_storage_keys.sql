-- =============================================================================
-- V5__file_storage_keys.sql
-- Clave de objeto en almacenamiento (local o S3/R2) para fotos privadas de avería.
-- =============================================================================

ALTER TABLE solicitudes ADD COLUMN foto_storage_key VARCHAR(300);
