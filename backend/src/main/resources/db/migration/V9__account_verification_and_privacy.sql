-- =============================================================================
-- V9__account_verification_and_privacy.sql
-- Verificación de cuentas (OTP correo/teléfono, documentos privados de técnico,
-- proveedor de identidad stub y reenvío tras rechazo) y cumplimiento de la
-- Ley N° 29733 de Protección de Datos Personales del Perú (consentimiento y ARCO).
-- Compatible con MySQL 8+ y H2.
-- =============================================================================

ALTER TABLE tecnicos ADD COLUMN email_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE tecnicos ADD COLUMN phone_verified BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE tecnicos SET email_verified = TRUE, phone_verified = TRUE WHERE estado <> 'PENDIENTE';

ALTER TABLE tecnico_verificaciones ADD COLUMN dni_back_url VARCHAR(300);
ALTER TABLE tecnico_verificaciones ADD COLUMN dni_back_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE tecnico_verificaciones ADD COLUMN selfie_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE tecnico_verificaciones ADD COLUMN identity_provider VARCHAR(50);
ALTER TABLE tecnico_verificaciones ADD COLUMN identity_status VARCHAR(40);
ALTER TABLE tecnico_verificaciones ADD COLUMN identity_verified_name VARCHAR(220);
ALTER TABLE tecnico_verificaciones ADD COLUMN identity_checked_at TIMESTAMP;
ALTER TABLE tecnico_verificaciones ADD COLUMN resubmitted_at TIMESTAMP;
ALTER TABLE tecnico_verificaciones ADD COLUMN resubmission_count INT NOT NULL DEFAULT 0;

ALTER TABLE configuracion_plataforma ADD COLUMN privacy_policy_version VARCHAR(30);
UPDATE configuracion_plataforma SET privacy_policy_version = 'v1.0-2026' WHERE id = 1;

CREATE TABLE codigos_verificacion_cuenta (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    usuario_id BIGINT NOT NULL,
    canal VARCHAR(20) NOT NULL,
    destino VARCHAR(160) NOT NULL,
    code_hash VARCHAR(64) NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    used_at TIMESTAMP,
    failed_attempts INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_cvc_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);
CREATE INDEX idx_cvc_usuario_canal_created ON codigos_verificacion_cuenta(usuario_id, canal, created_at);

CREATE TABLE consentimientos_datos (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    usuario_id BIGINT NOT NULL,
    accepted BOOLEAN NOT NULL,
    policy_version VARCHAR(30) NOT NULL,
    ip_address VARCHAR(64) NOT NULL,
    user_agent VARCHAR(255),
    accepted_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_cd_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);
CREATE INDEX idx_cd_usuario ON consentimientos_datos(usuario_id);

CREATE TABLE solicitudes_eliminacion_datos (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    usuario_id BIGINT NOT NULL,
    motivo VARCHAR(500),
    estado VARCHAR(20) NOT NULL,
    ip_address VARCHAR(64),
    requested_at TIMESTAMP NOT NULL,
    processed_at TIMESTAMP,
    processed_by VARCHAR(80),
    resolution_note VARCHAR(500),
    CONSTRAINT fk_sed_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);
CREATE INDEX idx_sed_usuario_estado ON solicitudes_eliminacion_datos(usuario_id, estado);
