-- =============================================================================
-- V4__invoicing_receipts.sql
-- Comprobantes internos en PDF por servicio pagado y facturas de comisión al
-- técnico, preparados para futura integración con PSE SUNAT (Nubefact, etc.).
-- =============================================================================

CREATE TABLE comprobantes_servicio (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    solicitud_id BIGINT NOT NULL UNIQUE,
    serie VARCHAR(10) NOT NULL,
    correlativo BIGINT NOT NULL,
    numero_completo VARCHAR(30) NOT NULL UNIQUE,
    moneda VARCHAR(5) NOT NULL DEFAULT 'PEN',
    subtotal DOUBLE NOT NULL,
    igv DOUBLE NOT NULL,
    total DOUBLE NOT NULL,
    comision_plataforma DOUBLE NOT NULL,
    estado_sunat VARCHAR(30) NOT NULL DEFAULT 'NO_APLICA',
    proveedor_pse VARCHAR(40),
    external_pse_id VARCHAR(120),
    hash_cpe VARCHAR(120),
    fecha_emision TIMESTAMP NOT NULL,
    CONSTRAINT fk_cs_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id)
);
CREATE INDEX idx_cs_fecha ON comprobantes_servicio(fecha_emision);

CREATE TABLE facturas_comision (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    solicitud_id BIGINT NOT NULL UNIQUE,
    tecnico_id BIGINT NOT NULL,
    serie VARCHAR(10) NOT NULL,
    correlativo BIGINT NOT NULL,
    numero_completo VARCHAR(30) NOT NULL UNIQUE,
    moneda VARCHAR(5) NOT NULL DEFAULT 'PEN',
    base_imponible DOUBLE NOT NULL,
    igv DOUBLE NOT NULL,
    total_comision DOUBLE NOT NULL,
    estado_sunat VARCHAR(30) NOT NULL DEFAULT 'PENDIENTE_PSE',
    proveedor_pse VARCHAR(40),
    external_pse_id VARCHAR(120),
    hash_cpe VARCHAR(120),
    fecha_emision TIMESTAMP NOT NULL,
    CONSTRAINT fk_fc_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id),
    CONSTRAINT fk_fc_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id)
);
CREATE INDEX idx_fc_tecnico ON facturas_comision(tecnico_id);
CREATE INDEX idx_fc_fecha ON facturas_comision(fecha_emision);
