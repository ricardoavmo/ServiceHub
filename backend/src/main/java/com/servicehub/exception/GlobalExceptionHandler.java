package com.servicehub.exception;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.HashMap;
import java.util.Map;

/** Manejador global de excepciones: traduce excepciones de negocio a respuestas HTTP adecuadas. */
@RestControllerAdvice
public class GlobalExceptionHandler {

    /** ResourceNotFoundException → 404 Not Found. */
    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<Map<String, String>> handleNotFound(ResourceNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", ex.getMessage()));
    }

    /** IllegalArgumentException → 400 Bad Request (datos inválidos, duplicados). */
    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleBadRequest(IllegalArgumentException ex) {
        return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
    }

    /** PagoRechazadoException → 409 Conflict (pago rechazado por pasarela, estado FALLIDO persistido). */
    @ExceptionHandler(PagoRechazadoException.class)
    public ResponseEntity<Map<String, String>> handlePagoRechazado(PagoRechazadoException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", ex.getMessage()));
    }

    /** IllegalStateException → 409 Conflict (transiciones de estado inválidas, integridad referencial). */
    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<Map<String, String>> handleConflict(IllegalStateException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", ex.getMessage()));
    }

    /** BadCredentialsException → 401 Unauthorized (credenciales incorrectas en login). */
    @ExceptionHandler(org.springframework.security.authentication.BadCredentialsException.class)
    public ResponseEntity<Map<String, String>> handleBadCredentials(org.springframework.security.authentication.BadCredentialsException ex) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of("error", "Unauthorized", "message", "Credenciales inválidas: usuario o contraseña incorrectos"));
    }

    /** AccessDeniedException → 403 Forbidden (usuario autenticado pero sin rol suficiente). */
    @ExceptionHandler(org.springframework.security.access.AccessDeniedException.class)
    public ResponseEntity<Map<String, String>> handleAccessDenied(org.springframework.security.access.AccessDeniedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", "Forbidden", "message", "Acceso denegado: no cuenta con el rol o permisos necesarios"));
    }

    /** RateLimitExceededException → 429 Too Many Requests con cabecera Retry-After. */
    @ExceptionHandler(RateLimitExceededException.class)
    public ResponseEntity<Map<String, Object>> handleRateLimit(RateLimitExceededException ex) {
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .header("Retry-After", String.valueOf(ex.getRetryAfterSeconds()))
                .body(Map.of(
                        "error", "Too Many Requests",
                        "message", ex.getMessage(),
                        "retryAfterSeconds", ex.getRetryAfterSeconds()
                ));
    }

    /** CuentaNoActivaException → 403 Forbidden (técnico pendiente o usuario desactivado con credenciales válidas). */
    @ExceptionHandler(CuentaNoActivaException.class)
    public ResponseEntity<Map<String, String>> handleCuentaNoActiva(CuentaNoActivaException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", "Forbidden", "message", ex.getMessage()));
    }

    /** DataIntegrityViolationException → 409 Conflict (violaciones de unicidad o restricciones de BD). */
    @ExceptionHandler(org.springframework.dao.DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, String>> handleDataIntegrity(org.springframework.dao.DataIntegrityViolationException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(Map.of("error", "Conflicto de integridad: registro duplicado o violación de clave foránea"));
    }

    /** Errores de validación @Valid → 400 Bad Request con detalle por campo. */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, Object>> handleValidation(MethodArgumentNotValidException ex) {
        Map<String, String> fieldErrors = new HashMap<>();
        ex.getBindingResult().getFieldErrors().forEach(fe -> fieldErrors.put(fe.getField(), fe.getDefaultMessage()));
        Map<String, Object> body = new HashMap<>();
        body.put("error", "Validación fallida");
        body.put("details", fieldErrors);
        return ResponseEntity.badRequest().body(body);
    }
}
