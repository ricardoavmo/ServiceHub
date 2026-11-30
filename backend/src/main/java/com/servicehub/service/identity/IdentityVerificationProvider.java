package com.servicehub.service.identity;

import java.time.LocalDateTime;

/**
 * Contrato desacoplado para validación de identidad por DNI en Perú.
 * <p>
 * Nota arquitectónica y regulatoria: RENIEC no ofrece una API REST pública gratuita;
 * la consulta oficial requiere convenio institucional o un proveedor autorizado
 * (configurado mediante {@code app.identity.provider} / {@code IDENTITY_PROVIDER}).
 * </p>
 */
public interface IdentityVerificationProvider {

    String getProviderName();

    IdentityVerificationResult verifyDni(String dni, String nombres, String apellidos);

    record IdentityVerificationResult(
            boolean verified,
            String status,
            String registeredFullName,
            String message,
            String providerName,
            LocalDateTime checkedAt) {
    }
}
