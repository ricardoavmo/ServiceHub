-- =============================================================================
-- V7__cancellations_and_noshow.sql
-- Reglas ejecutables de cancelación por franja horaria, penalidades, no-show
-- de técnico (strikes + suspensión) y no-show de cliente (evidencia GPS <100 m).
-- =============================================================================

ALTER TABLE configuracion_plataforma ADD COLUMN cancel_free_window_minutes INT DEFAULT 120;
ALTER TABLE configuracion_plataforma ADD COLUMN cancel_partial_window_minutes INT DEFAULT 30;
ALTER TABLE configuracion_plataforma ADD COLUMN cancel_partial_penalty_percent DOUBLE DEFAULT 50.0;
ALTER TABLE configuracion_plataforma ADD COLUMN cancel_late_penalty_percent DOUBLE DEFAULT 100.0;
ALTER TABLE configuracion_plataforma ADD COLUMN no_show_grace_minutes INT DEFAULT 30;
ALTER TABLE configuracion_plataforma ADD COLUMN no_show_max_strikes INT DEFAULT 3;
ALTER TABLE configuracion_plataforma ADD COLUMN no_show_suspension_days INT DEFAULT 7;
ALTER TABLE configuracion_plataforma ADD COLUMN client_no_show_visit_fee DOUBLE DEFAULT 35.0;
ALTER TABLE configuracion_plataforma ADD COLUMN client_no_show_max_distance_meters DOUBLE DEFAULT 100.0;

ALTER TABLE tecnicos ADD COLUMN no_show_strikes INT DEFAULT 0;
ALTER TABLE tecnicos ADD COLUMN suspended_until TIMESTAMP;

ALTER TABLE solicitudes ADD COLUMN cancel_penalty_amount DOUBLE;
ALTER TABLE solicitudes ADD COLUMN cancel_refund_amount DOUBLE;
ALTER TABLE solicitudes ADD COLUMN no_show_type VARCHAR(30);
