-- V12: Preferencia de idioma persistida en el perfil de usuario (es | en)

ALTER TABLE usuarios ADD COLUMN preferred_language VARCHAR(10) NOT NULL DEFAULT 'es';

UPDATE usuarios SET preferred_language = COALESCE(preferred_language, 'es');
