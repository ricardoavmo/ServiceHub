package com.servicehub.controller;

import com.servicehub.dto.TecnicoDTO;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.*;
import com.servicehub.repository.*;
import com.servicehub.service.TecnicoService;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Controlador REST para funciones administrativas normalizadas: validación documental, reportes, disputas, configuración y auditoría. */
@RestController
@RequiredArgsConstructor
public class AdminController {

    private final TecnicoRepository tecnicoRepo;
    private final ClienteRepository clienteRepo;
    private final UsuarioRepository usuarioRepo;
    private final TecnicoService tecnicoService;
    private final ReporteUsuarioRepository reporteRepo;
    private final DisputaRepository disputaRepo;
    private final ConfiguracionPlataformaRepository configRepo;
    private final AuditLogRepository auditRepo;
    private final SolicitudRepository solicitudRepo;
    private final EspecialidadRepository especialidadRepo;
    private final DistritoRepository distritoRepo;
    private final com.servicehub.service.notification.ExternalNotificationService externalNotificationService;
    private final com.servicehub.service.identity.IdentityVerificationProvider identityVerificationProvider;

    @PatchMapping("/api/admin/tecnicos/{id}/validar")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<TecnicoDTO> validarTecnico(@PathVariable Long id, @RequestBody ValidacionRequest req, Authentication auth) {
        Tecnico t = tecnicoService.findEntity(id);
        if (t.getVerificacion() == null) {
            t.setVerificacion(TecnicoVerificacion.builder().tecnico(t).build());
        }
        TecnicoVerificacion v = t.getVerificacion();
        String decision = req.getDecision() != null ? req.getDecision().trim().toLowerCase() : "pendiente";

        if ("aprobado".equalsIgnoreCase(decision)) {
            v.setApprovalStatus("aprobado");
            v.setApprovalNote(req.getNote());
            t.setEstado(EstadoTecnico.DISPONIBLE);
            t.setAvailableNow(true);
            t.setAccountStatus("activo");
            t.setVerificadoPorHub(true);
            v.setDniVerified(true);
            v.setDniBackVerified(true);
            v.setSelfieVerified(true);
            v.setPoliceRecordVerified(true);
            v.setSpecialtyCertVerified(true);
            usuarioRepo.findByTecnicoId(id).ifPresent(u -> {
                u.setActivo(true);
                usuarioRepo.save(u);
            });
        } else if ("rechazado".equalsIgnoreCase(decision)
                || "observado".equalsIgnoreCase(decision)
                || "mas_info".equalsIgnoreCase(decision)) {
            String cleanNote = TecnicoService.validarMotivoRechazo(req.getNote());
            v.setApprovalStatus(decision);
            v.setApprovalNote(cleanNote);
            if ("rechazado".equalsIgnoreCase(decision)) {
                t.setEstado(EstadoTecnico.INACTIVO);
                t.setAccountStatus("rechazado");
            } else {
                t.setEstado(EstadoTecnico.PENDIENTE);
                t.setAccountStatus("pendiente");
            }
            t.setAvailableNow(false);
            usuarioRepo.findByTecnicoId(id).ifPresent(u -> {
                u.setActivo(false);
                usuarioRepo.save(u);
            });
        } else {
            v.setApprovalStatus(decision);
            v.setApprovalNote(req.getNote());
        }
        String targetDesc = (t.getNombre() + " " + t.getApellido()).trim();
        if (v.getApprovalNote() != null && !v.getApprovalNote().isBlank()) {
            targetDesc = targetDesc + " — " + v.getApprovalNote().trim();
        }
        if (targetDesc.length() > 195) {
            targetDesc = targetDesc.substring(0, 195) + "...";
        }
        registrarAudit(auth.getName(), "Validación técnico (" + decision + ")", targetDesc);
        externalNotificationService.notifyTecnicoAsync(
                t,
                TipoEventoNotificacion.VALIDACION_TECNICO,
                Map.of(
                        "estado", decision,
                        "detalle", v.getApprovalNote() != null ? v.getApprovalNote() : ""));
        return ResponseEntity.ok(tecnicoService.toDTO(tecnicoRepo.save(t)));
    }

    /** Historial de validaciones de técnicos (exclusivo ADMIN): técnicos evaluados + bitácora cronológica. */
    @GetMapping("/api/admin/tecnicos/historial-validaciones")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<Map<String, Object>> historialValidaciones() {
        List<TecnicoDTO> tecnicos = tecnicoRepo.findAll().stream()
                .filter(t -> {
                    String st = t.getVerificacion() != null ? t.getVerificacion().getApprovalStatus() : null;
                    return st != null && !st.isBlank() && !"pendiente".equalsIgnoreCase(st);
                })
                .sorted(java.util.Comparator.comparing(Tecnico::getId, java.util.Comparator.reverseOrder()))
                .map(tecnicoService::toDTO)
                .toList();

        List<AuditLog> eventos = auditRepo.findTop100ByOrderByTimestampDesc().stream()
                .filter(a -> {
                    String act = a.getAction() != null ? a.getAction() : "";
                    return act.startsWith("Validación técnico")
                            || act.startsWith("Verificación DNI")
                            || "REENVIO_DOCUMENTOS_TECNICO".equals(act);
                })
                .toList();

        return ResponseEntity.ok(Map.of(
                "tecnicos", tecnicos,
                "eventos", eventos));
    }

    @PostMapping("/api/admin/tecnicos/{id}/verificar-identidad")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<TecnicoDTO> verificarIdentidadTecnico(@PathVariable Long id, Authentication auth) {
        Tecnico t = tecnicoService.findEntity(id);
        if (t.getVerificacion() == null) {
            t.setVerificacion(TecnicoVerificacion.builder().tecnico(t).build());
        }
        var check = identityVerificationProvider.verifyDni(t.getDni(), t.getNombre(), t.getApellido());
        TecnicoVerificacion v = t.getVerificacion();
        v.setIdentityProvider(check.providerName());
        v.setIdentityStatus(check.status());
        v.setIdentityVerifiedName(check.registeredFullName());
        v.setIdentityCheckedAt(check.checkedAt());
        registrarAudit(
                auth.getName(),
                "Verificación DNI (" + check.providerName() + " -> " + check.status() + ")",
                "Técnico #" + t.getId());
        return ResponseEntity.ok(tecnicoService.toDTO(tecnicoRepo.save(t)));
    }

    @PatchMapping("/api/admin/usuarios/{tipo}/{id}/estado")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<Map<String, String>> cambiarEstadoCuenta(
            @PathVariable String tipo, @PathVariable Long id, @RequestBody Map<String, String> body, Authentication auth) {
        String status = body.getOrDefault("accountStatus", "activo");
        boolean active = "activo".equalsIgnoreCase(status);
        if ("profesional".equalsIgnoreCase(tipo) || "tecnico".equalsIgnoreCase(tipo)) {
            Tecnico t = tecnicoService.findEntity(id);
            t.setAccountStatus(status);
            tecnicoRepo.save(t);
            usuarioRepo.findByTecnicoId(id).ifPresent(u -> {
                u.setActivo(active);
                usuarioRepo.save(u);
            });
            registrarAudit(auth.getName(), "Estado cuenta técnico -> " + status, t.getNombre());
        } else {
            Cliente c = clienteRepo.findById(id).orElseThrow(() -> new ResourceNotFoundException("Cliente no encontrado"));
            c.setAccountStatus(status);
            c.setActivo(active);
            clienteRepo.save(c);
            usuarioRepo.findByClienteId(id).ifPresent(u -> {
                u.setActivo(active);
                usuarioRepo.save(u);
            });
            registrarAudit(auth.getName(), "Estado cuenta cliente -> " + status, c.getNombre());
        }
        return ResponseEntity.ok(Map.of("accountStatus", status));
    }

    @GetMapping("/api/reportes")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<List<ReporteUsuario>> listarReportes() {
        return ResponseEntity.ok(reporteRepo.findAllByOrderByCreatedAtDesc());
    }

    @PostMapping("/api/reportes")
    @PreAuthorize("hasAnyRole('ADMIN', 'TECNICO', 'CLIENTE')")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<ReporteUsuario> crearReporte(@RequestBody ReporteRequest req) {
        SolicitudServicio sol = solicitudRepo.findById(req.getContractId())
                .orElseThrow(() -> new ResourceNotFoundException("Solicitud no encontrada"));
        return ResponseEntity.ok(reporteRepo.save(ReporteUsuario.builder()
                .solicitud(sol)
                .reporterRole(req.getReporterRole()).reporterName(req.getReporterName())
                .reportedName(req.getReportedName()).reportedRole(req.getReportedRole())
                .reason(req.getReason()).description(req.getDescription())
                .build()));
    }

    @PatchMapping("/api/reportes/{id}/resolver")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<ReporteUsuario> resolverReporte(@PathVariable Long id, @RequestBody Map<String, String> body, Authentication auth) {
        ReporteUsuario r = reporteRepo.findById(id).orElseThrow(() -> new ResourceNotFoundException("Reporte no encontrado"));
        r.setStatus(body.getOrDefault("status", "descartado"));
        r.setAdminResolutionNote(body.get("note"));
        registrarAudit(auth.getName(), "Resolución reporte #" + id + " (" + r.getStatus() + ")", r.getReportedName());
        return ResponseEntity.ok(reporteRepo.save(r));
    }

    @GetMapping("/api/config/public")
    @Transactional(readOnly = true)
    public ResponseEntity<Map<String, Object>> obtenerConfig() {
        ConfiguracionPlataforma cfg = configRepo.findById(1L).orElse(
                ConfiguracionPlataforma.builder()
                        .id(1L).commissionPercent(12.0)
                        .cancellationPolicy("Cancelación gratuita hasta 2 horas antes de la cita programada.")
                        .dataProtectionText("Conforme a la Ley N° 29733 de Protección de Datos Personales, ServiceHub resguarda los datos únicamente para validación y seguridad del servicio.")
                        .build());
        java.util.Map<String, Object> res = new java.util.LinkedHashMap<>();
        res.put("commissionPercent", cfg.getCommissionPercent());
        res.put("escrowReleaseHours", cfg.getEscrowReleaseHours() != null ? cfg.getEscrowReleaseHours() : 48);
        res.put("minWithdrawalAmount", cfg.getMinWithdrawalAmount() != null ? cfg.getMinWithdrawalAmount() : 20.0);
        res.put("cancelFreeWindowMinutes", cfg.getCancelFreeWindowMinutes() != null ? cfg.getCancelFreeWindowMinutes() : 120);
        res.put("cancelPartialWindowMinutes", cfg.getCancelPartialWindowMinutes() != null ? cfg.getCancelPartialWindowMinutes() : 30);
        res.put("cancelPartialPenaltyPercent", cfg.getCancelPartialPenaltyPercent() != null ? cfg.getCancelPartialPenaltyPercent() : 50.0);
        res.put("cancelLatePenaltyPercent", cfg.getCancelLatePenaltyPercent() != null ? cfg.getCancelLatePenaltyPercent() : 100.0);
        res.put("noShowGraceMinutes", cfg.getNoShowGraceMinutes() != null ? cfg.getNoShowGraceMinutes() : 30);
        res.put("noShowMaxStrikes", cfg.getNoShowMaxStrikes() != null ? cfg.getNoShowMaxStrikes() : 3);
        res.put("noShowSuspensionDays", cfg.getNoShowSuspensionDays() != null ? cfg.getNoShowSuspensionDays() : 7);
        res.put("clientNoShowVisitFee", cfg.getClientNoShowVisitFee() != null ? cfg.getClientNoShowVisitFee() : 35.0);
        res.put("clientNoShowMaxDistanceMeters", cfg.getClientNoShowMaxDistanceMeters() != null ? cfg.getClientNoShowMaxDistanceMeters() : 100.0);
        res.put("disputeWindowHours", cfg.getDisputeWindowHours() != null ? cfg.getDisputeWindowHours() : 48);
        res.put("maxContraofertasPorParte", cfg.getMaxContraofertasPorParte() != null ? cfg.getMaxContraofertasPorParte() : 3);
        res.put("vigenciaOfertaMinutos", cfg.getVigenciaOfertaMinutos() != null ? cfg.getVigenciaOfertaMinutos() : 60);
        res.put("minPresupuestoPlataforma", cfg.getMinPresupuestoPlataforma() != null ? cfg.getMinPresupuestoPlataforma() : 30.0);
        res.put("maxPresupuestoPlataforma", cfg.getMaxPresupuestoPlataforma() != null ? cfg.getMaxPresupuestoPlataforma() : 50000.0);
        res.put("broadcastTopN", cfg.getBroadcastTopN() != null ? cfg.getBroadcastTopN() : 5);
        res.put("broadcastTimeoutMinutes", cfg.getBroadcastTimeoutMinutes() != null ? cfg.getBroadcastTimeoutMinutes() : 5);
        res.put("broadcastInitialRadiusKm", cfg.getBroadcastInitialRadiusKm() != null ? cfg.getBroadcastInitialRadiusKm() : 8.0);
        res.put("broadcastExpandedRadiusKm", cfg.getBroadcastExpandedRadiusKm() != null ? cfg.getBroadcastExpandedRadiusKm() : 20.0);
        res.put("travelBufferMinutes", cfg.getTravelBufferMinutes() != null ? cfg.getTravelBufferMinutes() : 30);
        res.put("estimatedServiceDurationMinutes", cfg.getEstimatedServiceDurationMinutes() != null ? cfg.getEstimatedServiceDurationMinutes() : 90);
        res.put("weightDistance", cfg.getWeightDistance() != null ? cfg.getWeightDistance() : 35.0);
        res.put("weightRating", cfg.getWeightRating() != null ? cfg.getWeightRating() : 30.0);
        res.put("weightAcceptanceRate", cfg.getWeightAcceptanceRate() != null ? cfg.getWeightAcceptanceRate() : 20.0);
        res.put("weightResponseTime", cfg.getWeightResponseTime() != null ? cfg.getWeightResponseTime() : 15.0);
        res.put("categories", especialidadRepo.findAll().stream().map(Especialidad::getNombre).toList());
        res.put("coverageZones", distritoRepo.findByActivoTrueOrderByNombreAsc().stream().map(Distrito::getNombre).toList());
        res.put("cancellationPolicy", cfg.getCancellationPolicy() != null ? cfg.getCancellationPolicy() : "");
        res.put("privacyPolicyVersion", cfg.getPrivacyPolicyVersion() != null && !cfg.getPrivacyPolicyVersion().isBlank()
                ? cfg.getPrivacyPolicyVersion() : com.servicehub.service.PrivacyComplianceService.DEFAULT_POLICY_VERSION);
        res.put("dataProtectionText", cfg.getDataProtectionText() != null && !cfg.getDataProtectionText().isBlank()
                ? cfg.getDataProtectionText() : com.servicehub.service.PrivacyComplianceService.DEFAULT_DATA_PROTECTION_TEXT);
        return ResponseEntity.ok(res);
    }

    @PutMapping("/api/admin/config")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<ConfiguracionPlataforma> actualizarConfig(@RequestBody Map<String, Object> body, Authentication auth) {
        ConfiguracionPlataforma cfg = configRepo.findById(1L)
                .orElseGet(() -> ConfiguracionPlataforma.builder().id(1L).build());
        cfg.setId(1L);
        if (body.get("commissionPercent") instanceof Number n) cfg.setCommissionPercent(n.doubleValue());
        if (body.get("escrowReleaseHours") instanceof Number n) cfg.setEscrowReleaseHours(n.intValue());
        if (body.get("minWithdrawalAmount") instanceof Number n) cfg.setMinWithdrawalAmount(n.doubleValue());
        if (body.get("cancelFreeWindowMinutes") instanceof Number n) cfg.setCancelFreeWindowMinutes(n.intValue());
        if (body.get("cancelPartialWindowMinutes") instanceof Number n) cfg.setCancelPartialWindowMinutes(n.intValue());
        if (body.get("cancelPartialPenaltyPercent") instanceof Number n) cfg.setCancelPartialPenaltyPercent(n.doubleValue());
        if (body.get("cancelLatePenaltyPercent") instanceof Number n) cfg.setCancelLatePenaltyPercent(n.doubleValue());
        if (body.get("noShowGraceMinutes") instanceof Number n) cfg.setNoShowGraceMinutes(n.intValue());
        if (body.get("noShowMaxStrikes") instanceof Number n) cfg.setNoShowMaxStrikes(n.intValue());
        if (body.get("noShowSuspensionDays") instanceof Number n) cfg.setNoShowSuspensionDays(n.intValue());
        if (body.get("clientNoShowVisitFee") instanceof Number n) cfg.setClientNoShowVisitFee(n.doubleValue());
        if (body.get("clientNoShowMaxDistanceMeters") instanceof Number n) cfg.setClientNoShowMaxDistanceMeters(n.doubleValue());
        if (body.get("disputeWindowHours") instanceof Number n) cfg.setDisputeWindowHours(n.intValue());
        if (body.get("maxContraofertasPorParte") instanceof Number n) cfg.setMaxContraofertasPorParte(n.intValue());
        if (body.get("vigenciaOfertaMinutos") instanceof Number n) cfg.setVigenciaOfertaMinutos(n.intValue());
        if (body.get("minPresupuestoPlataforma") instanceof Number n) cfg.setMinPresupuestoPlataforma(n.doubleValue());
        if (body.get("maxPresupuestoPlataforma") instanceof Number n) cfg.setMaxPresupuestoPlataforma(n.doubleValue());
        if (body.get("broadcastTopN") instanceof Number n) cfg.setBroadcastTopN(n.intValue());
        if (body.get("broadcastTimeoutMinutes") instanceof Number n) cfg.setBroadcastTimeoutMinutes(n.intValue());
        if (body.get("broadcastInitialRadiusKm") instanceof Number n) cfg.setBroadcastInitialRadiusKm(n.doubleValue());
        if (body.get("broadcastExpandedRadiusKm") instanceof Number n) cfg.setBroadcastExpandedRadiusKm(n.doubleValue());
        if (body.get("travelBufferMinutes") instanceof Number n) cfg.setTravelBufferMinutes(n.intValue());
        if (body.get("estimatedServiceDurationMinutes") instanceof Number n) cfg.setEstimatedServiceDurationMinutes(n.intValue());
        if (body.get("weightDistance") instanceof Number n) cfg.setWeightDistance(n.doubleValue());
        if (body.get("weightRating") instanceof Number n) cfg.setWeightRating(n.doubleValue());
        if (body.get("weightAcceptanceRate") instanceof Number n) cfg.setWeightAcceptanceRate(n.doubleValue());
        if (body.get("weightResponseTime") instanceof Number n) cfg.setWeightResponseTime(n.doubleValue());
        if (body.get("privacyPolicyVersion") instanceof String s && !s.isBlank()) cfg.setPrivacyPolicyVersion(s.trim());
        if (body.get("cancellationPolicy") instanceof String s) cfg.setCancellationPolicy(s);
        if (body.get("dataProtectionText") instanceof String s) cfg.setDataProtectionText(s);
        registrarAudit(auth.getName(), "Actualización configuración plataforma", "Comisión " + cfg.getCommissionPercent() + "%");
        return ResponseEntity.ok(configRepo.save(cfg));
    }

    @GetMapping("/api/admin/audit-logs")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<List<AuditLog>> listarAuditLogs() {
        return ResponseEntity.ok(auditRepo.findTop100ByOrderByTimestampDesc());
    }

    private void registrarAudit(String actor, String action, String target) {
        auditRepo.save(AuditLog.builder().actor(actor).action(action).target(target).build());
    }

    @Data
    public static class ValidacionRequest {
        private String decision;
        private String note;
    }

    @Data
    public static class ReporteRequest {
        private Long contractId;
        private String reporterRole;
        private String reporterName;
        private String reportedName;
        private String reportedRole;
        private String reason;
        private String description;
    }

    @Data
    public static class DisputaRequest {
        private Long contractId;
        private Double amountInDispute;
        private String reason;
        private String clientStatement;
        private String proStatement;
    }
}
