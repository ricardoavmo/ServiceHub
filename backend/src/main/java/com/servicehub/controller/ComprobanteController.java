package com.servicehub.controller;

import com.servicehub.service.ComprobantePdfService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;

/**
 * Controlador REST para descarga de comprobantes internos PDF por servicio pagado,
 * facturas de comisión al técnico y reportes mensuales administrativos.
 */
@RestController
@RequestMapping("/api/comprobantes")
@RequiredArgsConstructor
public class ComprobanteController {

    private final ComprobantePdfService comprobantePdfService;

    @GetMapping(value = "/solicitud/{solicitudId}/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENTE', 'TECNICO')")
    public ResponseEntity<byte[]> descargarComprobanteServicio(
            @PathVariable Long solicitudId,
            Authentication auth) {
        boolean isAdmin = hasAdminRole(auth);
        ComprobantePdfService.PdfDocumentResult res =
                comprobantePdfService.generarComprobanteServicioPdf(solicitudId, auth.getName(), isAdmin);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=" + res.filename())
                .header("X-Comprobante-Numero", res.numeroCorrelativo())
                .contentType(MediaType.APPLICATION_PDF)
                .body(res.bytes());
    }

    @GetMapping(value = "/comision/{solicitudId}/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    @PreAuthorize("hasAnyRole('ADMIN', 'TECNICO')")
    public ResponseEntity<byte[]> descargarFacturaComision(
            @PathVariable Long solicitudId,
            Authentication auth) {
        boolean isAdmin = hasAdminRole(auth);
        ComprobantePdfService.PdfDocumentResult res =
                comprobantePdfService.generarFacturaComisionPdf(solicitudId, auth.getName(), isAdmin);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=" + res.filename())
                .header("X-Comprobante-Numero", res.numeroCorrelativo())
                .contentType(MediaType.APPLICATION_PDF)
                .body(res.bytes());
    }

    @GetMapping(value = "/admin/reporte-mensual", produces = "text/csv")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<byte[]> descargarReporteMensual(
            @RequestParam(required = false) Integer year,
            @RequestParam(required = false) Integer month,
            Authentication auth) {
        LocalDate now = LocalDate.now();
        int y = year != null ? year : now.getYear();
        int m = month != null ? month : now.getMonthValue();
        String csv = comprobantePdfService.generarReporteMensualAdminCsv(y, m, auth.getName());
        String filename = String.format("reporte_facturacion_%04d_%02d.csv", y, m);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=" + filename)
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(csv.getBytes(StandardCharsets.UTF_8));
    }

    private boolean hasAdminRole(Authentication auth) {
        return auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }
}
