package com.servicehub.controller;

import com.servicehub.dto.SolicitudDTO;
import com.servicehub.security.RealtimeSolicitudPublisher;
import com.servicehub.service.CancelacionNoShowService;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.Map;

/**
 * Controlador REST para vista previa y aplicación de políticas de cancelación y reportes de no-show.
 */
@RestController
@RequestMapping("/api/contratos")
@RequiredArgsConstructor
public class CancelacionController {

    private final CancelacionNoShowService cancelacionService;
    private final RealtimeSolicitudPublisher realtimeSolicitudPublisher;

    /** Devuelve el cálculo exacto de penalidad y reembolso antes de que el cliente confirme cancelar. */
    @GetMapping("/{id}/cancelacion-preview")
    @PreAuthorize("@authz.canAccessSolicitud(#id, authentication)")
    public ResponseEntity<CancelacionNoShowService.CancellationPreview> previewCancelacion(@PathVariable Long id) {
        return ResponseEntity.ok(cancelacionService.simularCancelacion(id, LocalDateTime.now()));
    }

    /** Cancela el contrato aplicando las ventanas horarias, reembolsos vía PaymentGateway y compensación. */
    @PostMapping("/{id}/cancelar-con-politica")
    @PreAuthorize("@authz.canAccessSolicitud(#id, authentication)")
    public ResponseEntity<Map<String, Object>> cancelarConPolitica(
            @PathVariable Long id,
            @RequestBody(required = false) MotivoRequest req,
            Authentication auth) {
        Map<String, Object> result = cancelacionService.aplicarCancelacionConReglas(
                id, req != null ? req.getMotivo() : null, auth.getName(), LocalDateTime.now());
        if (result.get("contrato") instanceof SolicitudDTO.Response resp) {
            realtimeSolicitudPublisher.publish(resp);
        }
        return ResponseEntity.ok(result);
    }

    /** El cliente (o ADMIN) reporta no-show del técnico tras cumplirse la tolerancia configurable. */
    @PostMapping("/{id}/no-show/tecnico")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('CLIENTE') and @authz.canActAsClienteOnSolicitud(#id, authentication))")
    public ResponseEntity<Map<String, Object>> noShowTecnico(
            @PathVariable Long id,
            @RequestBody(required = false) MotivoRequest req,
            Authentication auth) {
        Map<String, Object> result = cancelacionService.reportarNoShowTecnico(
                id, req != null ? req.getMotivo() : null, auth.getName(), LocalDateTime.now());
        if (result.get("contrato") instanceof SolicitudDTO.Response resp) {
            realtimeSolicitudPublisher.publish(resp);
        }
        return ResponseEntity.ok(result);
    }

    /** El técnico (o ADMIN) reporta no-show del cliente adjuntando ubicación GPS a menos de 100 m del domicilio. */
    @PostMapping("/{id}/no-show/cliente")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TECNICO') and @authz.canActAsTecnicoOnSolicitud(#id, authentication))")
    public ResponseEntity<Map<String, Object>> noShowCliente(
            @PathVariable Long id,
            @RequestBody ClientNoShowRequest req,
            Authentication auth) {
        Map<String, Object> result = cancelacionService.reportarNoShowCliente(
                id, req.getLat(), req.getLng(), req.getMotivo(), auth.getName());
        if (result.get("contrato") instanceof SolicitudDTO.Response resp) {
            realtimeSolicitudPublisher.publish(resp);
        }
        return ResponseEntity.ok(result);
    }

    @Data
    public static class MotivoRequest {
        private String motivo;
    }

    @Data
    public static class ClientNoShowRequest {
        private Double lat;
        private Double lng;
        private String motivo;
    }
}
