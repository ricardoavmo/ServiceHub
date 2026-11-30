package com.servicehub.controller;

import com.servicehub.model.EstadoRetiro;
import com.servicehub.service.RetiroBilleteraService;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

/** Panel administrativo para gestión de retiros de billetera y exportación CSV masiva. */
@RestController
@RequestMapping("/api/admin/retiros")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminRetirosController {

    private final RetiroBilleteraService retiroService;

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>> listar(
            @RequestParam(required = false) EstadoRetiro estado) {
        return ResponseEntity.ok(retiroService.listarRetirosAdmin(estado));
    }

    @PatchMapping("/{id}/aprobar")
    public ResponseEntity<Map<String, Object>> aprobar(
            @PathVariable Long id,
            @RequestBody(required = false) ResolucionRequest req,
            Authentication auth) {
        return ResponseEntity.ok(retiroService.aprobarRetiro(id, req != null ? req.getNotaAdmin() : null, auth.getName()));
    }

    @PatchMapping("/{id}/rechazar")
    public ResponseEntity<Map<String, Object>> rechazar(
            @PathVariable Long id,
            @RequestBody(required = false) ResolucionRequest req,
            Authentication auth) {
        return ResponseEntity.ok(retiroService.rechazarRetiro(id, req != null ? req.getNotaAdmin() : null, auth.getName()));
    }

    @PatchMapping("/{id}/pagar")
    public ResponseEntity<Map<String, Object>> marcarPagado(
            @PathVariable Long id,
            @RequestBody PagarRetiroRequest req,
            Authentication auth) {
        return ResponseEntity.ok(retiroService.marcarPagado(id, req.getNumeroOperacion(), req.getNotaAdmin(), auth.getName()));
    }

    @GetMapping(value = "/export-csv", produces = "text/csv")
    public ResponseEntity<byte[]> exportarCsv(
            @RequestParam(required = false) EstadoRetiro estado,
            Authentication auth) {
        String csv = retiroService.exportarLoteCsv(estado, auth.getName());
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=lote_retiros_servicehub.csv")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(csv.getBytes(StandardCharsets.UTF_8));
    }

    @Data
    public static class ResolucionRequest {
        private String notaAdmin;
    }

    @Data
    public static class PagarRetiroRequest {
        private String numeroOperacion;
        private String notaAdmin;
    }
}
