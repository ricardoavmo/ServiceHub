package com.servicehub.service.invoicing;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.UUID;

/**
 * Implementación sandbox de {@link ElectronicInvoiceProvider}.
 * Simula la emisión para desarrollo y pruebas sin conectarse a SUNAT/Nubefact.
 *
 * <p>Los documentos emitidos por este proveedor llevan estado {@code NO_APLICA} o
 * {@code ACEPTADO_SANDBOX} y <strong>carecen de validez tributaria</strong>.</p>
 */
@Slf4j
@Service
public class SandboxElectronicInvoiceProvider implements ElectronicInvoiceProvider {

    @Value("${app.invoicing.provider:sandbox}")
    private String providerName;

    @Override
    public String getProviderName() {
        return providerName;
    }

    @Override
    public InvoiceResult emitirComprobanteCliente(InvoiceRequest request) {
        String pseId = "pse_sbx_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        String hash = computeHash(request.numeroCompleto() + "|" + request.total());
        log.info("[INVOICING-SANDBOX] Comprobante interno {} generado (sin validez SUNAT) por S/ {}",
                request.numeroCompleto(), request.total());
        return new InvoiceResult(
                true,
                providerName,
                "NO_APLICA",
                pseId,
                hash,
                "Comprobante interno generado en modo sandbox (sin validez tributaria SUNAT).");
    }

    @Override
    public InvoiceResult emitirFacturaComision(InvoiceRequest request) {
        String pseId = "pse_com_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        String hash = computeHash(request.numeroCompleto() + "|" + request.total());
        log.info("[INVOICING-SANDBOX] Factura de comisión sandbox {} generada por S/ {}",
                request.numeroCompleto(), request.total());
        return new InvoiceResult(
                true,
                providerName,
                "ACEPTADO_SANDBOX",
                pseId,
                hash,
                "Factura de comisión generada en modo sandbox (requiere PSE Nubefact/SUNAT en producción).");
    }

    @Override
    public InvoiceResult consultarEstado(String externalPseId) {
        return new InvoiceResult(true, providerName, "ACEPTADO_SANDBOX", externalPseId, null, "Sandbox OK");
    }

    private String computeHash(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(digest).substring(0, 28);
        } catch (Exception e) {
            return "hash_sandbox";
        }
    }
}
