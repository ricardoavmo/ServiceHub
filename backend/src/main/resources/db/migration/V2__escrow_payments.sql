-- =============================================================================
-- V2__escrow_payments.sql
-- Soporte de pagos reales con escrow (retención), idempotencia y webhooks.
-- =============================================================================

ALTER TABLE solicitud_pagos ADD COLUMN proveedor VARCHAR(30);
ALTER TABLE solicitud_pagos ADD COLUMN id_transaccion_externa VARCHAR(120);
ALTER TABLE solicitud_pagos ADD COLUMN idempotency_key VARCHAR(100);
ALTER TABLE solicitud_pagos ADD COLUMN estado_pago VARCHAR(30) NOT NULL DEFAULT 'PENDIENTE';
ALTER TABLE solicitud_pagos ADD COLUMN monto_retenido DOUBLE DEFAULT 0.0;
ALTER TABLE solicitud_pagos ADD COLUMN monto_reembolsado DOUBLE DEFAULT 0.0;
ALTER TABLE solicitud_pagos ADD COLUMN fecha_liberacion TIMESTAMP;

CREATE UNIQUE INDEX idx_sp_idempotency_key ON solicitud_pagos(idempotency_key);
CREATE INDEX idx_sp_external_tx ON solicitud_pagos(id_transaccion_externa);
CREATE INDEX idx_sp_estado_pago ON solicitud_pagos(estado_pago);

ALTER TABLE configuracion_plataforma ADD COLUMN escrow_release_hours INT DEFAULT 48;

CREATE TABLE pago_webhook_eventos (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    event_id VARCHAR(120) NOT NULL UNIQUE,
    provider VARCHAR(30) NOT NULL,
    event_type VARCHAR(80),
    external_charge_id VARCHAR(120),
    processed_at TIMESTAMP NOT NULL
);
