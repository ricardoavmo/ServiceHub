package com.servicehub.controller;

import com.servicehub.service.DisputaService;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * Controlador REST completo para disputas: apertura dentro de plazo, evidencias privadas de ambas partes,
 * estados ABIERTA -> EN_REVISION -> RESUELTA, chat de solo texto, resolución financiera y métricas admin.
 */
@RestController
@RequestMapping("/api/disputas")
@RequiredArgsConstructor
public class DisputaController {

    private final DisputaService disputaService;

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENTE', 'TECNICO')")
    public ResponseEntity<List<Map<String, Object>>> listar(Authentication auth) {
        return ResponseEntity.ok(disputaService.listarParaUsuario(auth.getName()));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENTE', 'TECNICO')")
    public ResponseEntity<Map<String, Object>> detalle(@PathVariable Long id, Authentication auth) {
        return ResponseEntity.ok(disputaService.obtenerDetalle(id, auth.getName()));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENTE', 'TECNICO')")
    public ResponseEntity<Map<String, Object>> abrir(
            @RequestBody AbrirDisputaRequest req,
            Authentication auth) {
        Long solId = req.getSolicitudId() != null ? req.getSolicitudId() : req.getContractId();
        String statement = req.getStatement() != null ? req.getStatement()
                : (req.getClientStatement() != null ? req.getClientStatement() : req.getProStatement());
        return ResponseEntity.status(HttpStatus.CREATED).body(
                disputaService.abrirDisputa(
                        solId, req.getReason(), statement, req.getEvidenceStorageKey(),
                        auth.getName(), LocalDateTime.now()));
    }

    @PostMapping(value = "/{id}/evidencias", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENTE', 'TECNICO')")
    public ResponseEntity<Map<String, Object>> subirEvidencia(
            @PathVariable Long id,
            @RequestParam(value = "texto", required = false) String texto,
            @RequestParam(value = "archivo", required = false) MultipartFile archivo,
            Authentication auth) {
        return ResponseEntity.status(HttpStatus.CREATED).body(
                disputaService.agregarEvidencia(id, texto, archivo, auth.getName()));
    }

    @PatchMapping("/{id}/en-revision")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> pasarAEnRevision(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body,
            Authentication auth) {
        String nota = body != null ? body.get("nota") : null;
        return ResponseEntity.ok(disputaService.pasarAEnRevision(id, nota, auth.getName()));
    }

    @PostMapping("/{id}/mensajes")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENTE', 'TECNICO')")
    public ResponseEntity<Map<String, Object>> enviarMensaje(
            @PathVariable Long id,
            @RequestBody MensajeRequest req,
            Authentication auth) {
        return ResponseEntity.status(HttpStatus.CREATED).body(
                disputaService.enviarMensajeChat(id, req.getMensaje(), auth.getName()));
    }

    @PatchMapping("/{id}/resolver")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> resolver(
            @PathVariable Long id,
            @RequestBody ResolverDisputaRequest req,
            Authentication auth) {
        String outcome = req.getResultado() != null ? req.getResultado() : req.getStatus();
        String note = req.getNota() != null ? req.getNota() : req.getNote();
        return ResponseEntity.ok(
                disputaService.resolverDisputa(id, outcome, req.getRefundPercent(), note, auth.getName()));
    }

    @GetMapping("/admin/metricas-tecnicos")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<Map<String, Object>>> metricasPorTecnico() {
        return ResponseEntity.ok(disputaService.obtenerMetricasPorTecnico());
    }

    @Data
    public static class AbrirDisputaRequest {
        private Long solicitudId;
        private Long contractId;
        private String reason;
        private String statement;
        private String clientStatement;
        private String proStatement;
        private String evidenceStorageKey;
    }

    @Data
    public static class MensajeRequest {
        private String mensaje;
    }

    @Data
    public static class ResolverDisputaRequest {
        private String resultado; // FAVOR_CLIENTE | FAVOR_TECNICO | PARCIAL
        private String status;    // compatibilidad legacy
        private Integer refundPercent;
        private String nota;
        private String note;
    }
}
