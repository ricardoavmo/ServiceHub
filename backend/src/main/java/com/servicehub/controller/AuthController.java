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
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Controlador REST que expone los endpoints públicos de registro, login, recuperación y perfil. */
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private static final Set<String> ALLOWED_EXT = Set.of(".pdf", ".jpg", ".jpeg", ".png", ".webp", ".avif");
    private static final Duration RATE_LIMIT_WINDOW = Duration.ofMinutes(15);
    private static final int LOGIN_MAX_ATTEMPTS = 5;
    private static final int FORGOT_MAX_ATTEMPTS = 5;
    private static final int REGISTER_MAX_ATTEMPTS = 15;

    private final AuthService authService;
    private final PasswordResetService passwordResetService;
    private final AuthRateLimiter rateLimiter;
    private final AuditLogRepository auditLogRepository;

    /** Sube un documento de verificación (DNI, antecedentes, certificado o foto) para el registro de técnicos. */
    @PostMapping(value = "/documentos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, String>> subirDocumento(@RequestParam("archivo") MultipartFile archivo) {
        if (archivo == null || archivo.isEmpty()) {
            throw new IllegalArgumentException("El archivo es obligatorio");
        }
        String original = archivo.getOriginalFilename() != null ? archivo.getOriginalFilename() : "documento.pdf";
        String cleanName = original.replaceAll("[^a-zA-Z0-9._-]", "_");
        int dot = cleanName.lastIndexOf('.');
        String ext = dot >= 0 ? cleanName.substring(dot).toLowerCase() : "";
        if (!ALLOWED_EXT.contains(ext)) {
            throw new IllegalArgumentException("Formato no permitido. Usa PDF, JPG, PNG, WEBP o AVIF.");
        }
        try {
            Path dir = Paths.get("uploads", "documentos").toAbsolutePath().normalize();
            Files.createDirectories(dir);
            String storedName = UUID.randomUUID().toString().substring(0, 8) + "_" + cleanName;
            Path target = dir.resolve(storedName);
            Files.copy(archivo.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);
            return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                    "url", "/uploads/documentos/" + storedName,
                    "fileName", original
            ));
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo guardar el archivo: " + e.getMessage());
        }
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

        AuthResponse resp = authService.register(request);
        HttpStatus status = resp.getToken() == null ? HttpStatus.ACCEPTED : HttpStatus.CREATED;
        return ResponseEntity.status(status).body(resp);
    }

    /** Endpoint público de autenticación (login) con límite anti fuerza bruta por usuario + IP. */
    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(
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
                    "Demasiados intentos fallidos. Intenta nuevamente más tarde.",
                    preCheck.retryAfterSeconds());
        }

        try {
            AuthResponse response = authService.login(request);
            rateLimiter.reset("login", rateKey);
            return ResponseEntity.ok(response);
        } catch (BadCredentialsException | CuentaNoActivaException ex) {
            rateLimiter.recordAttempt("login", rateKey, LOGIN_MAX_ATTEMPTS, RATE_LIMIT_WINDOW);
            throw ex;
        }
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
    @org.springframework.web.bind.annotation.PutMapping("/mi-perfil")
    public ResponseEntity<AuthResponse> actualizarMiPerfil(
            Authentication authentication,
            @RequestBody com.servicehub.dto.auth.UpdateProfileRequest request) {
        if (authentication == null || !authentication.isAuthenticated() || "anonymousUser".equals(authentication.getPrincipal())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return ResponseEntity.ok(authService.actualizarMiPerfil(authentication.getName(), request));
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
}
