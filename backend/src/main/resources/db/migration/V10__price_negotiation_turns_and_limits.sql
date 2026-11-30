-- =============================================================================
-- V10__price_negotiation_turns_and_limits.sql
-- Negociación de precio con confirmación de ambas partes, turnos estrictos,
-- límite de contraofertas por parte y vencimiento automático.
-- Compatible con MySQL 8+ y H2.
-- =============================================================================

ALTER TABLE configuracion_plataforma ADD COLUMN max_contraofertas_por_parte INT DEFAULT 3;
ALTER TABLE configuracion_plataforma ADD COLUMN vigencia_oferta_minutos INT DEFAULT 60;
ALTER TABLE configuracion_plataforma ADD COLUMN min_presupuesto_plataforma DOUBLE DEFAULT 30.0;
ALTER TABLE configuracion_plataforma ADD COLUMN max_presupuesto_plataforma DOUBLE DEFAULT 50000.0;

UPDATE configuracion_plataforma
SET max_contraofertas_por_parte = 3,
    vigencia_oferta_minutos = 60,
    min_presupuesto_plataforma = 30.0,
    max_presupuesto_plataforma = 50000.0
WHERE id = 1 AND max_contraofertas_por_parte IS NULL;

ALTER TABLE ofertas_negociacion ADD COLUMN estado VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE';
ALTER TABLE ofertas_negociacion ADD COLUMN ronda INT NOT NULL DEFAULT 1;
ALTER TABLE ofertas_negociacion ADD COLUMN expires_at TIMESTAMP;
ALTER TABLE ofertas_negociacion ADD COLUMN responded_at TIMESTAMP;
ALTER TABLE ofertas_negociacion ADD COLUMN responded_by_rol VARCHAR(20);
ALTER TABLE ofertas_negociacion ADD COLUMN expiry_notified BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX idx_oferta_neg_sol_estado ON ofertas_negociacion(solicitud_id, estado);
CREATE INDEX idx_oferta_neg_estado_expires ON ofertas_negociacion(estado, expires_at);
