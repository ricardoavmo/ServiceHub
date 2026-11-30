package com.servicehub.service.identity;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.Locale;

/**
 * Implementación sandbox/stub local de {@link IdentityVerificationProvider}.
 * <p>
 * IMPORTANTE: Esta clase NO realiza llamadas HTTP ni inventa endpoints de RENIEC.
 * En un despliegue productivo con convenio vigente o proveedor autorizado de validación
 * de identidad, se debe registrar otra implementación de {@link IdentityVerificationProvider}
 * activada mediante {@code IDENTITY_PROVIDER} ({@code app.identity.provider}).
 * </p>
 */
@Service
@ConditionalOnProperty(name = "app.identity.provider", havingValue = "stub", matchIfMissing = true)
public class StubIdentityVerificationProvider implements IdentityVerificationProvider {

    @Override
    public String getProviderName() {
        return "stub";
    }

    @Override
    public IdentityVerificationResult verifyDni(String dni, String nombres, String apellidos) {
        LocalDateTime now = LocalDateTime.now();
        String cleanDni = dni != null ? dni.trim() : "";

        if (!cleanDni.matches("^\\d{8}$")) {
            return new IdentityVerificationResult(
                    false,
                    "FORMATO_INVALIDO",
                    null,
                    "El DNI debe contener exactamente 8 dígitos numéricos.",
                    getProviderName(),
                    now);
        }

        if (cleanDni.startsWith("0000")) {
            return new IdentityVerificationResult(
                    false,
                    "NO_ENCONTRADO",
                    null,
                    "DNI no encontrado en validación simulada (stub local sin conexión a RENIEC).",
                    getProviderName(),
                    now);
        }

        String full = ((nombres != null ? nombres.trim() : "") + " " + (apellidos != null ? apellidos.trim() : ""))
                .trim()
                .replaceAll("\\s+", " ")
                .toUpperCase(Locale.ROOT);

        return new IdentityVerificationResult(
                true,
                "VERIFICADO_STUB",
                full.isBlank() ? "CIUDADANO REGISTRADO" : full,
                "Validación simulada (stub local sin conexión a RENIEC)",
                getProviderName(),
                now);
    }
}
