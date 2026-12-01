package com.servicehub.security;

import java.time.Duration;

/**
 * Interfaz de limitación de intentos para endpoints de autenticación (anti fuerza bruta).
 * Permite intercambiar la implementación en memoria por Redis sin tocar controladores ni servicios.
 */
public interface AuthRateLimiter {

    record Decision(boolean allowed, long retryAfterSeconds, int remainingAttempts) {
        public Decision(boolean allowed, long retryAfterSeconds) {
            this(allowed, retryAfterSeconds, 0);
        }
    }

    /** Verifica si la clave está actualmente bloqueada (sin incrementar el contador). */
    Decision check(String scope, String key, int maxAttempts, Duration window);

    /** Registra un intento (p. ej. fallo de login) dentro de la ventana y devuelve si sigue permitido. */
    Decision recordAttempt(String scope, String key, int maxAttempts, Duration window);

    /** Reinicia el contador (p. ej. tras un login exitoso). */
    void reset(String scope, String key);
}
