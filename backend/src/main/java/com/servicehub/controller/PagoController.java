package com.servicehub.controller;

import com.servicehub.dto.SolicitudDTO;
import com.servicehub.service.PagoEscrowService;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** Controlador REST para webhooks de pasarela y reembolsos administrativos de pagos en escrow. */
@RestController
@RequestMapping("/api/pagos")
@RequiredArgsConstructor
public class PagoController {

    private final PagoEscrowService pagoEscrowService;

    /** Webhook público con validación criptográfica de firma HMAC e idempotencia por eventId. */
    @PostMapping("/webhook")
    public ResponseEntity<Map<String, Object>> recibirWebhook(
            @RequestBody String rawPayload,
            @RequestHeader(value = "X-Culqi-Signature", required = false) String culqiSignature,
            @RequestHeader(value = "X-Webhook-Signature", required = false) String genericSignature) {
        String signature = culqiSignature != null ? culqiSignature : genericSignature;
        try {
            boolean processed = pagoEscrowService.procesarWebhook(rawPayload, signature);
            return ResponseEntity.ok(Map.of(
                    "received", true,
                    "duplicate", !processed
            ));
        } catch (SecurityException ex) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", ex.getMessage()));
        }
    }

    /** Reembolso total o parcial de un pago retenido (solo ADMIN). */
    @PostMapping("/{solicitudId}/reembolsar")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<SolicitudDTO.Response> reembolsar(
            @PathVariable Long solicitudId,
            @RequestBody(required = false) ReembolsoRequest req,
            Authentication auth) {
        Double monto = req != null ? req.getAmount() : null;
        String motivo = req != null ? req.getReason() : "Reembolso aprobado por administrador";
        return ResponseEntity.ok(pagoEscrowService.reembolsar(solicitudId, monto, motivo, auth.getName()));
    }

    @Data
    public static class ReembolsoRequest {
        private Double amount;
        private String reason;
    }
}
