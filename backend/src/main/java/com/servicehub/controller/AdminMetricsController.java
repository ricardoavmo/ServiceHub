package com.servicehub.controller;

import com.servicehub.service.AdminAnalyticsService;
import com.servicehub.service.AdminReportExportService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.Map;

/**
 * Endpoints administrativos de analítica agregada (JPQL/SQL optimizado), exportación
 * Excel (Apache POI) / PDF (OpenPDF) y listados paginados con filtros (Tarea 4).
 */
@RestController
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminMetricsController {

    private final AdminAnalyticsService analyticsService;
    private final AdminReportExportService exportService;

    @GetMapping("/api/admin/metricas/dashboard")
    public ResponseEntity<Map<String, Object>> obtenerDashboard(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta,
            @RequestParam(defaultValue = "MES") String agrupacion) {
        return ResponseEntity.ok(analyticsService.obtenerMetricasDashboard(desde, hasta, agrupacion));
    }

    @GetMapping("/api/admin/metricas/export/excel")
    public ResponseEntity<byte[]> exportarExcel(
            @RequestParam(defaultValue = "resumen") String tipo,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta) {
        AdminReportExportService.ExportFile file = exportService.exportarExcel(tipo, desde, hasta);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(file.contentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + file.filename() + "\"")
                .body(file.bytes());
    }

    @GetMapping("/api/admin/metricas/export/pdf")
    public ResponseEntity<byte[]> exportarPdf(
            @RequestParam(defaultValue = "resumen") String tipo,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta) {
        AdminReportExportService.ExportFile file = exportService.exportarPdf(tipo, desde, hasta);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(file.contentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + file.filename() + "\"")
                .body(file.bytes());
    }

    @GetMapping("/api/admin/listados/usuarios")
    public ResponseEntity<Map<String, Object>> listarUsuariosPaginados(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "TODOS") String rol,
            @RequestParam(defaultValue = "TODOS") String estado,
            @RequestParam(required = false) String q) {
        return ResponseEntity.ok(analyticsService.listarUsuariosPaginados(page, size, rol, estado, q));
    }

    @GetMapping("/api/admin/listados/contratos")
    public ResponseEntity<Map<String, Object>> listarContratosPaginados(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "TODOS") String estado,
            @RequestParam(required = false) String distrito,
            @RequestParam(required = false) Long especialidadId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta,
            @RequestParam(required = false) String q) {
        return ResponseEntity.ok(
                analyticsService.listarContratosPaginados(page, size, estado, distrito, especialidadId, desde, hasta, q));
    }

    @GetMapping("/api/admin/listados/retiros")
    public ResponseEntity<Map<String, Object>> listarRetirosPaginados(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "TODOS") String estado,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta,
            @RequestParam(required = false) String q) {
        return ResponseEntity.ok(
                analyticsService.listarRetirosPaginados(page, size, estado, desde, hasta, q));
    }

    @GetMapping("/api/admin/listados/auditoria")
    public ResponseEntity<Map<String, Object>> listarAuditoriaPaginada(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size,
            @RequestParam(required = false) String actor,
            @RequestParam(required = false) String accion,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta) {
        return ResponseEntity.ok(
                analyticsService.listarAuditoriaPaginada(page, size, actor, accion, desde, hasta));
    }
}
