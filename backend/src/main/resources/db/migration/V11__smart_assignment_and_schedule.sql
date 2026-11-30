-- V11: Asignación inteligente multi-técnico, agenda semanal, bloqueos, reprogramación bilateral y recordatorios

ALTER TABLE configuracion_plataforma ADD COLUMN broadcast_top_n INT DEFAULT 5;
ALTER TABLE configuracion_plataforma ADD COLUMN broadcast_timeout_minutes INT DEFAULT 5;
ALTER TABLE configuracion_plataforma ADD COLUMN broadcast_initial_radius_km DOUBLE PRECISION DEFAULT 8.0;
ALTER TABLE configuracion_plataforma ADD COLUMN broadcast_expanded_radius_km DOUBLE PRECISION DEFAULT 20.0;
ALTER TABLE configuracion_plataforma ADD COLUMN travel_buffer_minutes INT DEFAULT 30;
ALTER TABLE configuracion_plataforma ADD COLUMN estimated_service_duration_minutes INT DEFAULT 90;
ALTER TABLE configuracion_plataforma ADD COLUMN weight_distance DOUBLE PRECISION DEFAULT 35.0;
ALTER TABLE configuracion_plataforma ADD COLUMN weight_rating DOUBLE PRECISION DEFAULT 30.0;
ALTER TABLE configuracion_plataforma ADD COLUMN weight_acceptance_rate DOUBLE PRECISION DEFAULT 20.0;
ALTER TABLE configuracion_plataforma ADD COLUMN weight_response_time DOUBLE PRECISION DEFAULT 15.0;

UPDATE configuracion_plataforma
SET broadcast_top_n = COALESCE(broadcast_top_n, 5),
    broadcast_timeout_minutes = COALESCE(broadcast_timeout_minutes, 5),
    broadcast_initial_radius_km = COALESCE(broadcast_initial_radius_km, 8.0),
    broadcast_expanded_radius_km = COALESCE(broadcast_expanded_radius_km, 20.0),
    travel_buffer_minutes = COALESCE(travel_buffer_minutes, 30),
    estimated_service_duration_minutes = COALESCE(estimated_service_duration_minutes, 90),
    weight_distance = COALESCE(weight_distance, 35.0),
    weight_rating = COALESCE(weight_rating, 30.0),
    weight_acceptance_rate = COALESCE(weight_acceptance_rate, 20.0),
    weight_response_time = COALESCE(weight_response_time, 15.0);

ALTER TABLE solicitudes ADD COLUMN es_abierta BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE solicitudes ADD COLUMN broadcast_oleada INT NOT NULL DEFAULT 0;
ALTER TABLE solicitudes ADD COLUMN broadcast_expires_at TIMESTAMP NULL;
ALTER TABLE solicitudes ADD COLUMN reminder_24h_sent BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE solicitudes ADD COLUMN reminder_1h_sent BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE ofertas_broadcast_tecnico (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    solicitud_id BIGINT NOT NULL,
    tecnico_id BIGINT NOT NULL,
    puntaje DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    distancia_km DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    oleada INT NOT NULL DEFAULT 1,
    estado VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
    enviada_en TIMESTAMP NOT NULL,
    expira_en TIMESTAMP NOT NULL,
    respondida_en TIMESTAMP NULL,
    CONSTRAINT fk_broadcast_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id) ON DELETE CASCADE,
    CONSTRAINT fk_broadcast_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id) ON DELETE CASCADE
);

CREATE INDEX idx_broadcast_sol_estado ON ofertas_broadcast_tecnico (solicitud_id, estado);
CREATE INDEX idx_broadcast_tec_estado ON ofertas_broadcast_tecnico (tecnico_id, estado);

CREATE TABLE disponibilidad_tecnicos (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    tecnico_id BIGINT NOT NULL,
    dia_semana INT NOT NULL,
    hora_inicio VARCHAR(10) NOT NULL,
    hora_fin VARCHAR(10) NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT fk_disp_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id) ON DELETE CASCADE
);

CREATE INDEX idx_disp_tecnico_dia ON disponibilidad_tecnicos (tecnico_id, dia_semana);

CREATE TABLE bloqueos_agenda (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    tecnico_id BIGINT NOT NULL,
    fecha_inicio TIMESTAMP NOT NULL,
    fecha_fin TIMESTAMP NOT NULL,
    motivo VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_bloqueo_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id) ON DELETE CASCADE
);

CREATE INDEX idx_bloqueo_tecnico_fechas ON bloqueos_agenda (tecnico_id, fecha_inicio, fecha_fin);

CREATE TABLE propuestas_reprogramacion (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    solicitud_id BIGINT NOT NULL,
    proposed_by_role VARCHAR(20) NOT NULL,
    proposed_by_name VARCHAR(120) NOT NULL,
    nueva_fecha VARCHAR(20) NOT NULL,
    nueva_hora VARCHAR(20) NOT NULL,
    motivo VARCHAR(500),
    estado VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
    created_at TIMESTAMP NOT NULL,
    responded_at TIMESTAMP NULL,
    responded_by_rol VARCHAR(20) NULL,
    CONSTRAINT fk_reprog_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id) ON DELETE CASCADE
);

CREATE INDEX idx_reprog_solicitud_estado ON propuestas_reprogramacion (solicitud_id, estado);
