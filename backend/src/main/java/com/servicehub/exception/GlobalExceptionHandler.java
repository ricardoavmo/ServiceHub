package com.servicehub.exception;

import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.HashMap;
import java.util.Map;

/** Manejador global de excepciones: traduce excepciones de negocio a respuestas HTTP adecuadas. */
@Slf4j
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
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", ex.getMessage(), "message", ex.getMessage()));
    }

    /** Bloqueo optimista o pesimista simultáneo → 409 Conflict con mensaje claro. */
    @ExceptionHandler({
            org.springframework.dao.OptimisticLockingFailureException.class,
            jakarta.persistence.OptimisticLockException.class,
            org.springframework.dao.PessimisticLockingFailureException.class
    })
    public ResponseEntity<Map<String, String>> handleConcurrencyConflict(Exception ex) {
        String msg = "Conflicto de concurrencia: el estado de la negociación cambió simultáneamente. Refresca e inténtalo de nuevo.";
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", msg, "message", msg));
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
        String corr = MDC.get("correlationId");
        if (corr != null) {
            body.put("correlationId", corr);
        }
        return ResponseEntity.badRequest().body(body);
    }

    /** Fallback centralizado para errores no controlados sin exponer trazas internas al cliente. */
    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, String>> handleUnexpected(Exception ex) {
        String corr = MDC.get("correlationId");
        if (ex instanceof org.springframework.security.core.AuthenticationException) {
            Map<String, String> authBody = new HashMap<>();
            authBody.put("error", "Unauthorized");
            authBody.put("message", "No autenticado o credenciales inválidas");
            if (corr != null) authBody.put("correlationId", corr);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(authBody);
        }
        if (ex instanceof org.springframework.http.converter.HttpMessageNotReadableException
                || ex instanceof org.springframework.web.bind.MissingServletRequestParameterException) {
            Map<String, String> badBody = new HashMap<>();
            badBody.put("error", "Bad Request");
            badBody.put("message", "Formato de solicitud inválido o parámetro requerido faltante");
            if (corr != null) badBody.put("correlationId", corr);
            return ResponseEntity.badRequest().body(badBody);
        }
        if (ex instanceof org.springframework.web.ErrorResponse errResp) {
            Map<String, String> errBody = new HashMap<>();
            errBody.put("error", errResp.getStatusCode().toString());
            errBody.put("message", ex.getMessage() != null ? ex.getMessage() : "Solicitud rechazada");
            if (corr != null) errBody.put("correlationId", corr);
            return ResponseEntity.status(errResp.getStatusCode()).body(errBody);
        }
        log.error("Error interno no controlado [correlationId={}]: {}", corr, ex.getMessage(), ex);
        Map<String, String> body = new HashMap<>();
        body.put("error", "Internal Server Error");
        body.put("message", "Ocurrió un error interno inesperado.");
        if (corr != null) {
            body.put("correlationId", corr);
        }
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(body);
    }
}
