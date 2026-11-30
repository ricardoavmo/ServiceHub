-- =============================================================================
-- V3__wallet_withdrawals.sql
-- Cuentas bancarias cifradas (AES-GCM) y flujo de retiros con reserva de saldo.
-- =============================================================================

ALTER TABLE configuracion_plataforma ADD COLUMN min_withdrawal_amount DOUBLE DEFAULT 20.0;

CREATE TABLE cuentas_bancarias_tecnico (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    tecnico_id BIGINT NOT NULL,
    banco VARCHAR(80) NOT NULL,
    tipo_cuenta VARCHAR(30) NOT NULL,
    numero_cifrado VARCHAR(512) NOT NULL,
    ultimos_cuatro VARCHAR(4) NOT NULL,
    titular VARCHAR(150) NOT NULL,
    documento_titular VARCHAR(20) NOT NULL,
    activa BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_cbt_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id)
);
CREATE INDEX idx_cbt_tecnico ON cuentas_bancarias_tecnico(tecnico_id);

CREATE TABLE solicitudes_retiro (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    version BIGINT,
    tecnico_id BIGINT NOT NULL,
    cuenta_bancaria_id BIGINT,
    monto DOUBLE NOT NULL,
    estado VARCHAR(20) NOT NULL,
    nota_admin VARCHAR(500),
    numero_operacion VARCHAR(100),
    transaccion_reserva_id BIGINT,
    fecha_solicitud TIMESTAMP NOT NULL,
    fecha_resolucion TIMESTAMP,
    CONSTRAINT fk_sr_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id),
    CONSTRAINT fk_sr_cuenta FOREIGN KEY (cuenta_bancaria_id) REFERENCES cuentas_bancarias_tecnico(id)
);
CREATE INDEX idx_sr_tecnico ON solicitudes_retiro(tecnico_id);
CREATE INDEX idx_sr_estado ON solicitudes_retiro(estado);
