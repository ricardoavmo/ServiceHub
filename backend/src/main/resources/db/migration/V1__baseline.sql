-- =============================================================================
-- V1__baseline.sql
-- Esquema base normalizado (3FN) de ServiceHub compatible con MySQL 8+ y H2.
-- =============================================================================

CREATE TABLE distritos (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(80) NOT NULL UNIQUE,
    zona VARCHAR(60),
    activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE especialidades (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL UNIQUE,
    descripcion VARCHAR(255)
);

CREATE TABLE configuracion_plataforma (
    id BIGINT PRIMARY KEY,
    commission_percent DOUBLE,
    cancellation_policy VARCHAR(2000),
    data_protection_text VARCHAR(2000)
);

CREATE TABLE clientes (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    apellido VARCHAR(100) NOT NULL,
    dni VARCHAR(20) NOT NULL UNIQUE,
    email VARCHAR(150) NOT NULL,
    telefono VARCHAR(20),
    direccion VARCHAR(255),
    avatar_url VARCHAR(500),
    distrito_id BIGINT,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    account_status VARCHAR(20),
    calificacion DOUBLE,
    review_count INT,
    latitud DOUBLE,
    longitud DOUBLE,
    email_verified BOOLEAN NOT NULL DEFAULT TRUE,
    phone_verified BOOLEAN NOT NULL DEFAULT TRUE,
    joined_at VARCHAR(20),
    CONSTRAINT fk_cliente_distrito FOREIGN KEY (distrito_id) REFERENCES distritos(id)
);
CREATE INDEX idx_cliente_email ON clientes(email);

CREATE TABLE tecnicos (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    version BIGINT,
    nombre VARCHAR(100) NOT NULL,
    apellido VARCHAR(100) NOT NULL,
    dni VARCHAR(20) NOT NULL UNIQUE,
    telefono VARCHAR(20),
    email VARCHAR(150),
    direccion VARCHAR(255),
    especialidad_id BIGINT NOT NULL,
    estado VARCHAR(20) NOT NULL,
    distrito_id BIGINT,
    calificacion DOUBLE,
    servicios_completados INT,
    avatar_url VARCHAR(500),
    bio VARCHAR(1000),
    anios_experiencia INT,
    tarifa_base DOUBLE,
    horario VARCHAR(120),
    latitud DOUBLE,
    longitud DOUBLE,
    verificado_por_hub BOOLEAN NOT NULL DEFAULT FALSE,
    porcentaje_recomendacion INT,
    available_now BOOLEAN NOT NULL DEFAULT TRUE,
    account_status VARCHAR(20),
    joined_at VARCHAR(20),
    CONSTRAINT fk_tecnico_especialidad FOREIGN KEY (especialidad_id) REFERENCES especialidades(id),
    CONSTRAINT fk_tecnico_distrito FOREIGN KEY (distrito_id) REFERENCES distritos(id)
);
CREATE INDEX idx_tecnico_estado ON tecnicos(estado);

CREATE TABLE tecnico_verificaciones (
    tecnico_id BIGINT PRIMARY KEY,
    approval_status VARCHAR(20),
    approval_note VARCHAR(500),
    dni_url VARCHAR(300),
    dni_verified BOOLEAN NOT NULL DEFAULT FALSE,
    police_record_url VARCHAR(300),
    police_record_verified BOOLEAN NOT NULL DEFAULT FALSE,
    specialty_cert_url VARCHAR(300),
    specialty_cert_verified BOOLEAN NOT NULL DEFAULT FALSE,
    selfie_url VARCHAR(300),
    CONSTRAINT fk_tv_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id)
);

CREATE TABLE tecnico_especialidades_adicionales (
    tecnico_id BIGINT NOT NULL,
    especialidad_id BIGINT NOT NULL,
    PRIMARY KEY (tecnico_id, especialidad_id),
    CONSTRAINT fk_tea_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id),
    CONSTRAINT fk_tea_esp FOREIGN KEY (especialidad_id) REFERENCES especialidades(id)
);

CREATE TABLE tecnico_distritos_cobertura (
    tecnico_id BIGINT NOT NULL,
    distrito_id BIGINT NOT NULL,
    PRIMARY KEY (tecnico_id, distrito_id),
    CONSTRAINT fk_tdc_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id),
    CONSTRAINT fk_tdc_distrito FOREIGN KEY (distrito_id) REFERENCES distritos(id)
);

CREATE TABLE cliente_favoritos (
    cliente_id BIGINT NOT NULL,
    tecnico_id BIGINT NOT NULL,
    PRIMARY KEY (cliente_id, tecnico_id),
    CONSTRAINT fk_cf_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id),
    CONSTRAINT fk_cf_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id)
);

CREATE TABLE usuarios (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    rol VARCHAR(20) NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    password_changed_at TIMESTAMP,
    cliente_id BIGINT UNIQUE,
    tecnico_id BIGINT UNIQUE,
    CONSTRAINT fk_usuario_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id),
    CONSTRAINT fk_usuario_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id)
);

CREATE TABLE password_reset_tokens (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    usuario_id BIGINT NOT NULL,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    used_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_prt_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);
CREATE INDEX idx_prt_usuario ON password_reset_tokens(usuario_id);

CREATE TABLE solicitudes (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    version BIGINT,
    codigo VARCHAR(30),
    titulo VARCHAR(255) NOT NULL,
    descripcion VARCHAR(1000) NOT NULL,
    direccion_servicio VARCHAR(255) NOT NULL,
    latitud_servicio DOUBLE,
    longitud_servicio DOUBLE,
    distrito_id BIGINT,
    prioridad VARCHAR(20) NOT NULL,
    estado VARCHAR(20) NOT NULL,
    fecha_solicitud TIMESTAMP NOT NULL,
    fecha_asignacion TIMESTAMP,
    fecha_completada TIMESTAMP,
    cliente_id BIGINT NOT NULL,
    especialidad_requerida_id BIGINT NOT NULL,
    tecnico_asignado_id BIGINT,
    diagnostico VARCHAR(2000),
    foto_url VARCHAR(500),
    fecha_programada VARCHAR(20),
    hora_programada VARCHAR(20),
    presupuesto_propuesto DOUBLE,
    monto_acordado DOUBLE,
    codigo_verificacion VARCHAR(10),
    notas_ejecucion VARCHAR(2000),
    CONSTRAINT fk_sol_distrito FOREIGN KEY (distrito_id) REFERENCES distritos(id),
    CONSTRAINT fk_sol_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id),
    CONSTRAINT fk_sol_esp FOREIGN KEY (especialidad_requerida_id) REFERENCES especialidades(id),
    CONSTRAINT fk_sol_tec FOREIGN KEY (tecnico_asignado_id) REFERENCES tecnicos(id)
);
CREATE INDEX idx_solicitud_codigo ON solicitudes(codigo);
CREATE INDEX idx_solicitud_estado ON solicitudes(estado);

CREATE TABLE solicitud_tracking (
    solicitud_id BIGINT PRIMARY KEY,
    cliente_lat DOUBLE,
    cliente_lng DOUBLE,
    pro_lat DOUBLE,
    pro_lng DOUBLE,
    distancia_inicial_km DOUBLE,
    ultima_actualizacion TIMESTAMP,
    progreso_ruta INT,
    eta_minutos INT,
    CONSTRAINT fk_st_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id)
);

CREATE TABLE solicitud_pagos (
    solicitud_id BIGINT PRIMARY KEY,
    tasa_comision DOUBLE,
    ajuste_extra_monto DOUBLE,
    ajuste_extra_aprobado BOOLEAN NOT NULL DEFAULT FALSE,
    ajuste_extra_motivo VARCHAR(500),
    metodo_pago VARCHAR(50),
    fecha_pago TIMESTAMP,
    numero_recibo VARCHAR(50),
    CONSTRAINT fk_sp_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id)
);

CREATE TABLE solicitud_fotos (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    solicitud_id BIGINT NOT NULL,
    tipo VARCHAR(20) NOT NULL,
    url VARCHAR(500) NOT NULL,
    fecha_subida TIMESTAMP NOT NULL,
    CONSTRAINT fk_sf_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id)
);

CREATE TABLE solicitud_checklist (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    solicitud_id BIGINT NOT NULL,
    label VARCHAR(200) NOT NULL,
    done BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT fk_sc_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id)
);

CREATE TABLE solicitud_materiales (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    solicitud_id BIGINT NOT NULL,
    name VARCHAR(150) NOT NULL,
    cost DOUBLE NOT NULL,
    CONSTRAINT fk_sm_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id)
);

CREATE TABLE solicitud_timeline (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    solicitud_id BIGINT NOT NULL,
    status VARCHAR(30) NOT NULL,
    label VARCHAR(150) NOT NULL,
    actor VARCHAR(120) NOT NULL,
    timestamp TIMESTAMP NOT NULL,
    note VARCHAR(500),
    CONSTRAINT fk_stl_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id)
);

CREATE TABLE ofertas_negociacion (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    solicitud_id BIGINT NOT NULL,
    by_role VARCHAR(20) NOT NULL,
    by_name VARCHAR(120) NOT NULL,
    amount DOUBLE NOT NULL,
    comment VARCHAR(500),
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_on_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id)
);

CREATE TABLE mensajes_chat (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    solicitud_id BIGINT NOT NULL,
    sender_role VARCHAR(20) NOT NULL,
    sender_name VARCHAR(120) NOT NULL,
    text VARCHAR(2000) NOT NULL,
    timestamp TIMESTAMP NOT NULL,
    CONSTRAINT fk_mc_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id)
);

CREATE TABLE resenas (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    solicitud_id BIGINT NOT NULL,
    tecnico_id BIGINT,
    cliente_id BIGINT,
    author_name VARCHAR(120) NOT NULL,
    author_role VARCHAR(20) NOT NULL,
    rating INT NOT NULL,
    comment VARCHAR(1000),
    tags VARCHAR(300),
    recommended BOOLEAN NOT NULL DEFAULT TRUE,
    photo_url VARCHAR(500),
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_res_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id),
    CONSTRAINT fk_res_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id),
    CONSTRAINT fk_res_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id)
);

CREATE TABLE portafolio_trabajos (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    tecnico_id BIGINT NOT NULL,
    title VARCHAR(150) NOT NULL,
    description VARCHAR(1000) NOT NULL,
    image_url VARCHAR(500),
    completed_date VARCHAR(20),
    distrito_id BIGINT,
    CONSTRAINT fk_pt_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id),
    CONSTRAINT fk_pt_distrito FOREIGN KEY (distrito_id) REFERENCES distritos(id)
);

CREATE TABLE billetera_transacciones (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    tecnico_id BIGINT NOT NULL,
    type VARCHAR(20) NOT NULL,
    description VARCHAR(250) NOT NULL,
    gross_amount DOUBLE NOT NULL,
    commission_amount DOUBLE NOT NULL,
    net_amount DOUBLE NOT NULL,
    date VARCHAR(30) NOT NULL,
    status VARCHAR(20) NOT NULL,
    CONSTRAINT fk_bt_tecnico FOREIGN KEY (tecnico_id) REFERENCES tecnicos(id)
);

CREATE TABLE notificaciones (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    target_role VARCHAR(20) NOT NULL,
    usuario_destino_id BIGINT,
    solicitud_id BIGINT,
    title VARCHAR(150) NOT NULL,
    message VARCHAR(500) NOT NULL,
    type VARCHAR(30) NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_not_usuario FOREIGN KEY (usuario_destino_id) REFERENCES usuarios(id),
    CONSTRAINT fk_not_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id)
);

CREATE TABLE disputas (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    solicitud_id BIGINT NOT NULL UNIQUE,
    amount_in_dispute DOUBLE NOT NULL,
    reason VARCHAR(200) NOT NULL,
    client_statement VARCHAR(1500),
    pro_statement VARCHAR(1500),
    status VARCHAR(30) NOT NULL,
    resolution_note VARCHAR(500),
    refund_percent INT,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_disp_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id)
);

CREATE TABLE reportes_usuario (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    solicitud_id BIGINT NOT NULL,
    reportante_usuario_id BIGINT,
    reportado_usuario_id BIGINT,
    reporter_role VARCHAR(20) NOT NULL,
    reporter_name VARCHAR(120) NOT NULL,
    reported_name VARCHAR(120) NOT NULL,
    reported_role VARCHAR(20) NOT NULL,
    reason VARCHAR(150) NOT NULL,
    description VARCHAR(1500) NOT NULL,
    status VARCHAR(20) NOT NULL,
    admin_resolution_note VARCHAR(500),
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_rep_solicitud FOREIGN KEY (solicitud_id) REFERENCES solicitudes(id),
    CONSTRAINT fk_rep_reportante FOREIGN KEY (reportante_usuario_id) REFERENCES usuarios(id),
    CONSTRAINT fk_rep_reportado FOREIGN KEY (reportado_usuario_id) REFERENCES usuarios(id)
);

CREATE TABLE audit_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    actor VARCHAR(120) NOT NULL,
    action VARCHAR(150) NOT NULL,
    target VARCHAR(200) NOT NULL,
    timestamp TIMESTAMP NOT NULL
);
