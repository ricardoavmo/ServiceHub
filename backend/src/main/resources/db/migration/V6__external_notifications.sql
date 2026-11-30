-- =============================================================================
-- V6__external_notifications.sql
-- Preferencias por usuario (canal x tipo de evento), suscripciones Web Push
-- (VAPID) y registro auditable de entregas externas con reintentos.
-- =============================================================================

CREATE TABLE preferencias_notificacion (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    usuario_id BIGINT NOT NULL,
    canal VARCHAR(30) NOT NULL,
    tipo_evento VARCHAR(50) NOT NULL,
    habilitado BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT fk_pref_notif_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id),
    CONSTRAINT uq_pref_notif_usr_canal_ev UNIQUE (usuario_id, canal, tipo_evento)
);
CREATE INDEX idx_pref_notif_usr ON preferencias_notificacion(usuario_id);

CREATE TABLE notificacion_entregas (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    usuario_id BIGINT,
    destinatario VARCHAR(200),
    canal VARCHAR(30) NOT NULL,
    tipo_evento VARCHAR(50) NOT NULL,
    asunto VARCHAR(200) NOT NULL,
    estado VARCHAR(20) NOT NULL,
    intentos INT NOT NULL DEFAULT 1,
    error_detalle VARCHAR(500),
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_notif_ent_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);
CREATE INDEX idx_notif_ent_usr ON notificacion_entregas(usuario_id);
CREATE INDEX idx_notif_ent_estado ON notificacion_entregas(estado);

CREATE TABLE web_push_subscriptions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    usuario_id BIGINT NOT NULL,
    endpoint VARCHAR(500) NOT NULL,
    p256dh VARCHAR(255) NOT NULL,
    auth_secret VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_wps_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);
CREATE INDEX idx_wps_usuario ON web_push_subscriptions(usuario_id);
