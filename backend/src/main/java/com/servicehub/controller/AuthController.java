package com.servicehub.controller;

import com.servicehub.dto.auth.AuthResponse;
import com.servicehub.dto.auth.ForgotPasswordRequest;
import com.servicehub.dto.auth.LoginRequest;
import com.servicehub.dto.auth.RegisterRequest;
import com.servicehub.dto.auth.ResetPasswordRequest;
import com.servicehub.exception.CuentaNoActivaException;
import com.servicehub.exception.RateLimitExceededException;
import com.servicehub.model.AuditLog;
import com.servicehub.repository.AuditLogRepository;
import com.servicehub.security.AuthRateLimiter;
import com.servicehub.service.AuthService;
import com.servicehub.service.PasswordResetService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.time.Duration;
import java.util.Locale;
import java.util.Map;

/** Controlador REST que expone los endpoints públicos de registro, login, recuperación y perfil. */
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private static final Duration RATE_LIMIT_WINDOW = Duration.ofMinutes(15);
    private static final int LOGIN_MAX_ATTEMPTS = 5;
    private static final int FORGOT_MAX_ATTEMPTS = 5;
    private static final int REGISTER_MAX_ATTEMPTS = 15;
    private static final int DOCUMENT_UPLOAD_MAX_ATTEMPTS = 20;

    private final AuthService authService;
    private final PasswordResetService passwordResetService;
    private final com.servicehub.service.AccountVerificationService accountVerificationService;
    private final AuthRateLimiter rateLimiter;
    private final AuditLogRepository auditLogRepository;
    private final com.servicehub.service.storage.FileStorageService fileStorageService;

    /** Sube un documento de verificación privado (DNI, antecedentes, certificado o foto) para el registro de técnicos. */
    @PostMapping(value = "/documentos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, String>> subirDocumento(
            @RequestParam("archivo") MultipartFile archivo,
            Authentication authentication,
            HttpServletRequest httpRequest) {
        String ip = extractClientIp(httpRequest);
        String authName = extractAuthenticatedUsername(authentication);
        String rateKey = authName != null ? "user:" + authName : "ip:" + ip;

        AuthRateLimiter.Decision decision = rateLimiter.recordAttempt(
                "documentos", rateKey, DOCUMENT_UPLOAD_MAX_ATTEMPTS, RATE_LIMIT_WINDOW);
        if (!decision.allowed()) {
            logRateLimitBlock("documentos", rateKey);
            throw new RateLimitExceededException(
                    "Demasiadas cargas de documentos. Intenta nuevamente más tarde.",
                    decision.retryAfterSeconds());
        }

        if (archivo == null || archivo.isEmpty()) {
            throw new IllegalArgumentException("El archivo es obligatorio");
        }
        String original = archivo.getOriginalFilename() != null ? archivo.getOriginalFilename() : "documento.pdf";
        var stored = fileStorageService.store(
                archivo,
                com.servicehub.service.storage.StorageScope.PRIVATE,
                "documentos",
                true);
        if (authName != null) {
            String key = stored.objectKey();
            auditLogRepository.save(AuditLog.builder()
                    .actor(authName)
                    .action("ARCHIVO_PRIVADO_SUBIDO")
                    .target(key.length() > 190 ? key.substring(0, 190) : key)
                    .build());
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "url", stored.url(),
                "objectKey", stored.objectKey(),
                "fileName", original
        ));
    }

    /** Endpoint público de registro de usuarios con límite de intentos por IP. */
    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(
            @Valid @RequestBody RegisterRequest request,
            HttpServletRequest httpRequest) {
        String ip = extractClientIp(httpRequest);
        AuthRateLimiter.Decision decision = rateLimiter.recordAttempt(
                "register", ip, REGISTER_MAX_ATTEMPTS, RATE_LIMIT_WINDOW);
        if (!decision.allowed()) {
            logRateLimitBlock("register", ip);
            throw new RateLimitExceededException(
                    "Demasiados intentos de registro. Intenta nuevamente más tarde.",
                    decision.retryAfterSeconds());
        }

        AuthResponse resp = authService.register(request, ip, httpRequest.getHeader("User-Agent"));
        HttpStatus status = resp.getToken() == null ? HttpStatus.ACCEPTED : HttpStatus.CREATED;
        return ResponseEntity.status(status).body(resp);
    }

    /** Permite a un técnico pendiente/rechazado consultar el estado y motivo de observación con sus credenciales. */
    @PostMapping("/verificacion/estado-postulacion")
    public ResponseEntity<Map<String, Object>> consultarEstadoPostulacion(
            @RequestBody com.servicehub.service.AccountVerificationService.EstadoPostulacionRequest request,
            HttpServletRequest httpRequest) {
        String ip = extractClientIp(httpRequest);
        String userKey = (request != null && request.getUsername() != null
                ? request.getUsername().trim().toLowerCase(Locale.ROOT) : "anon") + "|" + ip;
        AuthRateLimiter.Decision preCheck = rateLimiter.check(
                "postulacion-status", userKey, LOGIN_MAX_ATTEMPTS, RATE_LIMIT_WINDOW);
        if (!preCheck.allowed()) {
            logRateLimitBlock("postulacion-status", userKey);
            throw new RateLimitExceededException(
                    "Demasiados intentos fallidos. Intenta nuevamente más tarde.",
                    preCheck.retryAfterSeconds());
        }
        try {
            Map<String, Object> resp = accountVerificationService.consultarEstadoPostulacion(
                    request != null ? request.getUsername() : null,
                    request != null ? request.getPassword() : null);
            rateLimiter.reset("postulacion-status", userKey);
            return ResponseEntity.ok(resp);
        } catch (BadCredentialsException ex) {
            rateLimiter.recordAttempt("postulacion-status", userKey, LOGIN_MAX_ATTEMPTS, RATE_LIMIT_WINDOW);
            throw ex;
        }
    }

    /** Permite a un técnico rechazado u observado reenviar su documentación privada corregida. */
    @PostMapping("/verificacion/reenviar-documentos")
    public ResponseEntity<Map<String, Object>> reenviarDocumentos(
            @RequestBody com.servicehub.service.AccountVerificationService.ReenviarDocumentosRequest request,
            Authentication authentication,
            HttpServletRequest httpRequest) {
        String authName = extractAuthenticatedUsername(authentication);
        if (authName == null) {
            String ip = extractClientIp(httpRequest);
            String userKey = (request != null && request.getUsername() != null
                    ? request.getUsername().trim().toLowerCase(Locale.ROOT) : "anon") + "|" + ip;
            AuthRateLimiter.Decision preCheck = rateLimiter.check(
                    "reenviar-docs", userKey, LOGIN_MAX_ATTEMPTS, RATE_LIMIT_WINDOW);
            if (!preCheck.allowed()) {
                logRateLimitBlock("reenviar-docs", userKey);
                throw new RateLimitExceededException(
                        "Demasiados intentos fallidos. Intenta nuevamente más tarde.",
                        preCheck.retryAfterSeconds());
            }
            try {
                Map<String, Object> resp = accountVerificationService.reenviarDocumentos(null, request);
                rateLimiter.reset("reenviar-docs", userKey);
                return ResponseEntity.ok(resp);
            } catch (BadCredentialsException ex) {
                rateLimiter.recordAttempt("reenviar-docs", userKey, LOGIN_MAX_ATTEMPTS, RATE_LIMIT_WINDOW);
                throw ex;
            }
        }
        return ResponseEntity.ok(accountVerificationService.reenviarDocumentos(authName, request));
    }

    private String extractAuthenticatedUsername(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            return null;
        }
        return authentication.getName();
    }

    /** Endpoint público de autenticación (login) con límite anti fuerza bruta por usuario + IP. */
    @PostMapping("/login")
    public ResponseEntity<?> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest) {
        String username = request.getUsername().trim().toLowerCase(Locale.ROOT);
        String ip = extractClientIp(httpRequest);
        String rateKey = username + "|" + ip;

        AuthRateLimiter.Decision preCheck = rateLimiter.check(
                "login", rateKey, LOGIN_MAX_ATTEMPTS, RATE_LIMIT_WINDOW);
        if (!preCheck.allowed()) {
            logRateLimitBlock("login", rateKey);
            throw new RateLimitExceededException(
                    "Demasiados intentos fallidos. Podrás volver a intentar en "
                            + formatRetryAfter(preCheck.retryAfterSeconds()) + ".",
                    preCheck.retryAfterSeconds());
        }

        try {
            AuthResponse response = authService.login(request);
            rateLimiter.reset("login", rateKey);
            return ResponseEntity.ok(response);
        } catch (BadCredentialsException ex) {
            AuthRateLimiter.Decision afterFail = rateLimiter.recordAttempt(
                    "login", rateKey, LOGIN_MAX_ATTEMPTS, RATE_LIMIT_WINDOW);
            int remaining = afterFail.remainingAttempts();
            Map<String, Object> body = new java.util.LinkedHashMap<>();
            body.put("error", "Unauthorized");
            body.put("remainingAttempts", remaining);
            body.put("maxAttempts", LOGIN_MAX_ATTEMPTS);
            if (remaining <= 0) {
                long retryAfter = Math.max(1L, afterFail.retryAfterSeconds());
                body.put("retryAfterSeconds", retryAfter);
                body.put("message", "Credenciales inválidas. Has agotado tus " + LOGIN_MAX_ATTEMPTS
                        + " intentos; podrás volver a intentar en " + formatRetryAfter(retryAfter) + ".");
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .header("Retry-After", String.valueOf(retryAfter))
                        .body(body);
            }
            String intentoLabel = remaining == 1 ? "intento" : "intentos";
            body.put("message", "Usuario o contraseña incorrectos. Te quedan " + remaining + " "
                    + intentoLabel + " antes del bloqueo temporal.");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(body);
        } catch (CuentaNoActivaException ex) {
            rateLimiter.recordAttempt("login", rateKey, LOGIN_MAX_ATTEMPTS, RATE_LIMIT_WINDOW);
            throw ex;
        }
    }

    private static String formatRetryAfter(long totalSeconds) {
        long secs = Math.max(1L, totalSeconds);
        long minutes = secs / 60;
        long remSeconds = secs % 60;
        if (minutes <= 0) {
            return secs + (secs == 1 ? " segundo" : " segundos");
        }
        if (remSeconds == 0) {
            return minutes + (minutes == 1 ? " minuto" : " minutos");
        }
        return minutes + " min " + remSeconds + " s";
    }

    /** Solicitud de recuperación de contraseña. Siempre devuelve 200 con el mismo mensaje genérico. */
    @PostMapping("/forgot-password")
    public ResponseEntity<Map<String, String>> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request,
            HttpServletRequest httpRequest) {
        String ip = extractClientIp(httpRequest);
        AuthRateLimiter.Decision decision = rateLimiter.recordAttempt(
                "forgot-password", ip, FORGOT_MAX_ATTEMPTS, RATE_LIMIT_WINDOW);
        if (!decision.allowed()) {
            logRateLimitBlock("forgot-password", ip);
            throw new RateLimitExceededException(
                    "Demasiadas solicitudes de recuperación. Intenta nuevamente más tarde.",
                    decision.retryAfterSeconds());
        }

        passwordResetService.requestPasswordReset(request.getEmail());
        return ResponseEntity.ok(Map.of(
                "message",
                "Si el correo está registrado, recibirás un enlace para restablecer tu contraseña en los próximos minutos."
        ));
    }

    /** Restablecimiento de contraseña mediante token temporal de un solo uso. */
    @PostMapping("/reset-password")
    public ResponseEntity<Map<String, String>> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        passwordResetService.resetPassword(request.getToken(), request.getNewPassword());
        return ResponseEntity.ok(Map.of(
                "message",
                "Contraseña restablecida correctamente. Ya puedes iniciar sesión."
        ));
    }

    /** Endpoint para obtener el perfil del usuario autenticado actual. */
    @GetMapping("/me")
    public ResponseEntity<AuthResponse> me(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated() || "anonymousUser".equals(authentication.getPrincipal())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return ResponseEntity.ok(authService.getCurrentUser(authentication.getName()));
    }

    /** Actualiza el perfil del usuario autenticado (Cliente o Técnico) sin modificar DNI ni nombre. */
    @PutMapping("/mi-perfil")
    public ResponseEntity<AuthResponse> actualizarMiPerfil(
            Authentication authentication,
            @Valid @RequestBody com.servicehub.dto.auth.UpdateProfileRequest request) {
        if (authentication == null || !authentication.isAuthenticated() || "anonymousUser".equals(authentication.getPrincipal())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return ResponseEntity.ok(authService.actualizarMiPerfil(authentication.getName(), request));
    }

    /** Persiste el idioma preferido ('es' o 'en') en el perfil del usuario autenticado. */
    @PatchMapping("/idioma")
    public ResponseEntity<Map<String, String>> actualizarIdiomaPreferido(
            Authentication authentication,
            @Valid @RequestBody(required = false) IdiomaPreferidoRequest body) {
        if (authentication == null || !authentication.isAuthenticated() || "anonymousUser".equals(authentication.getPrincipal())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        String rawLang = body != null ? body.getPreferredLanguage() : null;
        String updated = authService.actualizarIdiomaPreferido(authentication.getName(), rawLang);
        return ResponseEntity.ok(Map.of("preferredLanguage", updated));
    }

    private String extractClientIp(HttpServletRequest request) {
        if (request == null) return "unknown";
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }

    private void logRateLimitBlock(String scope, String target) {
        auditLogRepository.save(AuditLog.builder()
                .actor("SECURITY_RATE_LIMITER")
                .action("AUTH_RATE_LIMIT_BLOCKED_" + scope.toUpperCase(Locale.ROOT).replace('-', '_'))
                .target(target.length() > 190 ? target.substring(0, 190) : target)
                .build());
    }

    @Data
    public static class IdiomaPreferidoRequest {
        private String preferredLanguage;
    }
}
