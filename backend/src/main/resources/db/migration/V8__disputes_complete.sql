-- =============================================================================
-- V8__disputes_complete.sql
-- Disputas completas: plazo configurable, estados ABIERTA -> EN_REVISION -> RESUELTA,
-- evidencias privadas de ambas partes, chat de solo texto y línea de tiempo.
-- =============================================================================

ALTER TABLE configuracion_plataforma ADD COLUMN dispute_window_hours INT DEFAULT 48;

ALTER TABLE disputas ADD COLUMN resultado_resolucion VARCHAR(30);
ALTER TABLE disputas ADD COLUMN monto_reembolso_cliente DOUBLE;
ALTER TABLE disputas ADD COLUMN monto_liberado_tecnico DOUBLE;
ALTER TABLE disputas ADD COLUMN resolved_at TIMESTAMP;
ALTER TABLE disputas ADD COLUMN opened_by_role VARCHAR(20);

CREATE TABLE disputa_evidencias (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    disputa_id BIGINT NOT NULL,
    author_role VARCHAR(20) NOT NULL,
    author_name VARCHAR(120) NOT NULL,
    texto VARCHAR(1500),
    archivo_storage_key VARCHAR(300),
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_de_disputa FOREIGN KEY (disputa_id) REFERENCES disputas(id)
);
CREATE INDEX idx_de_disputa ON disputa_evidencias(disputa_id);

CREATE TABLE disputa_mensajes (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    disputa_id BIGINT NOT NULL,
    sender_role VARCHAR(20) NOT NULL,
    sender_name VARCHAR(120) NOT NULL,
    mensaje VARCHAR(1500) NOT NULL,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_dm_disputa FOREIGN KEY (disputa_id) REFERENCES disputas(id)
);
CREATE INDEX idx_dm_disputa ON disputa_mensajes(disputa_id);

CREATE TABLE disputa_eventos (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    disputa_id BIGINT NOT NULL,
    estado VARCHAR(30) NOT NULL,
    etiqueta VARCHAR(200) NOT NULL,
    actor VARCHAR(120) NOT NULL,
    nota VARCHAR(500),
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_dev_disputa FOREIGN KEY (disputa_id) REFERENCES disputas(id)
);
CREATE INDEX idx_dev_disputa ON disputa_eventos(disputa_id);
