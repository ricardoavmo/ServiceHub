package com.servicehub.config;

import io.jsonwebtoken.io.Decoders;
import jakarta.annotation.PostConstruct;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Valida en el arranque la fortaleza de la clave JWT (>= 256 bits) y,
 * en el perfil 'prod', que todas las variables críticas estén configuradas sin comodines.
 */
@Component
public class EnvironmentSecurityValidator {

    private final Environment environment;

    public EnvironmentSecurityValidator(Environment environment) {
        this.environment = environment;
    }

    @PostConstruct
    public void validate() {
        String jwtSecret = environment.getProperty("jwt.secret");
        validateJwtSecret(jwtSecret);

        if (environment.acceptsProfiles(Profiles.of("prod"))) {
            validateProdRequiredProperties();
        }
    }

    public static byte[] decodeAndValidateJwtSecret(String secret) {
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException(
                    "jwt.secret (JWT_SECRET) es obligatorio. Genera uno con: openssl rand -base64 32");
        }
        byte[] keyBytes;
        try {
            keyBytes = Decoders.BASE64.decode(secret.trim());
        } catch (RuntimeException ex) {
            keyBytes = secret.trim().getBytes(StandardCharsets.UTF_8);
        }
        if (keyBytes.length < 32) {
            throw new IllegalStateException(
                    "jwt.secret (JWT_SECRET) debe tener al menos 256 bits (32 bytes). Actual: "
                            + (keyBytes.length * 8) + " bits. Genera uno con: openssl rand -base64 32");
        }
        return keyBytes;
    }

    private void validateJwtSecret(String secret) {
        decodeAndValidateJwtSecret(secret);
    }

    private void validateProdRequiredProperties() {
        List<String> missing = new ArrayList<>();
        if (isBlank(environment.getProperty("spring.datasource.url"))) missing.add("DB_URL");
        if (isBlank(environment.getProperty("spring.datasource.username"))) missing.add("DB_USERNAME");
        if (isBlank(environment.getProperty("spring.datasource.password"))) missing.add("DB_PASSWORD");
        if (isBlank(environment.getProperty("jwt.secret"))) missing.add("JWT_SECRET");
        if (isBlank(environment.getProperty("app.crypto.bank-account-key"))) missing.add("BANK_ACCOUNT_ENCRYPTION_KEY");

        String corsOrigins = environment.getProperty("app.cors.allowed-origins");
        if (isBlank(corsOrigins)) {
            missing.add("CORS_ALLOWED_ORIGINS");
        } else if (corsOrigins.contains("*")) {
            throw new IllegalStateException(
                    "Configuración inválida en producción: CORS_ALLOWED_ORIGINS no puede contener comodines ('*').");
        }

        if ("true".equalsIgnoreCase(environment.getProperty("app.verification.sandbox-expose-code"))) {
            throw new IllegalStateException(
                    "Configuración insegura en producción: VERIFICATION_SANDBOX_EXPOSE_CODE (app.verification.sandbox-expose-code) no puede ser 'true' en prod.");
        }

        String jwt = environment.getProperty("jwt.secret", "");
        String bankKey = environment.getProperty("app.crypto.bank-account-key", "");
        String webhookSecret = environment.getProperty("app.payment.culqi.webhook-secret", "");
        if (jwt.startsWith("DEV_LOCAL_ONLY") || bankKey.startsWith("DEV_LOCAL_ONLY")
                || "dev-culqi-webhook-secret".equals(webhookSecret)) {
            throw new IllegalStateException(
                    "Configuración insegura en producción: se detectaron claves de desarrollo por defecto (DEV_LOCAL_ONLY / dev-culqi-webhook-secret).");
        }

        if ("true".equalsIgnoreCase(environment.getProperty("app.payment.culqi.live-http"))) {
            if (isBlank(environment.getProperty("app.payment.culqi.secret-key"))) missing.add("CULQI_SECRET_KEY");
            if (isBlank(webhookSecret)) missing.add("CULQI_WEBHOOK_SECRET");
        }

        if (!missing.isEmpty()) {
            throw new IllegalStateException(
                    "No se puede iniciar ServiceHub en producción. Faltan variables obligatorias: "
                            + String.join(", ", missing));
        }
    }

    private boolean isBlank(String val) {
        return val == null || val.isBlank();
    }
}
