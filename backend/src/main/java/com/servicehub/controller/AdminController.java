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

/** Controlador REST para funciones administrativas: validación documental, reportes, disputas, configuración y auditoría. */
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

    @PatchMapping("/api/admin/tecnicos/{id}/validar")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<TecnicoDTO> validarTecnico(@PathVariable Long id, @RequestBody ValidacionRequest req, Authentication auth) {
        Tecnico t = tecnicoService.findEntity(id);
        t.setApprovalStatus(req.getDecision());
        t.setApprovalNote(req.getNote());
        if ("aprobado".equalsIgnoreCase(req.getDecision())) {
            t.setEstado(EstadoTecnico.DISPONIBLE);
            t.setVerificadoPorHub(true);
            t.setDniVerified(true);
            t.setPoliceRecordVerified(true);
            t.setSpecialtyCertVerified(true);
            usuarioRepo.findByTecnicoId(id).ifPresent(u -> {
                u.setActivo(true);
                usuarioRepo.save(u);
            });
        } else if ("rechazado".equalsIgnoreCase(req.getDecision())) {
            t.setEstado(EstadoTecnico.INACTIVO);
        }
        registrarAudit(auth.getName(), "Validación técnico (" + req.getDecision() + ")", t.getNombre() + " " + t.getApellido());
        return ResponseEntity.ok(tecnicoService.toDTO(tecnicoRepo.save(t)));
    }

    @PatchMapping("/api/admin/usuarios/{tipo}/{id}/estado")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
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
    public ResponseEntity<List<ReporteUsuario>> listarReportes() {
        return ResponseEntity.ok(reporteRepo.findAllByOrderByCreatedAtDesc());
    }

    @PostMapping("/api/reportes")
    @PreAuthorize("hasAnyRole('ADMIN', 'TECNICO', 'CLIENTE')")
    public ResponseEntity<ReporteUsuario> crearReporte(@RequestBody ReporteUsuario reporte) {
        return ResponseEntity.ok(reporteRepo.save(reporte));
    }

    @PatchMapping("/api/reportes/{id}/resolver")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ReporteUsuario> resolverReporte(@PathVariable Long id, @RequestBody Map<String, String> body, Authentication auth) {
        ReporteUsuario r = reporteRepo.findById(id).orElseThrow(() -> new ResourceNotFoundException("Reporte no encontrado"));
        r.setStatus(body.getOrDefault("status", "descartado"));
        r.setAdminResolutionNote(body.get("note"));
        registrarAudit(auth.getName(), "Resolución reporte #" + id + " (" + r.getStatus() + ")", r.getReportedName());
        return ResponseEntity.ok(reporteRepo.save(r));
    }

    @GetMapping("/api/disputas")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<Disputa>> listarDisputas() {
        return ResponseEntity.ok(disputaRepo.findAllByOrderByCreatedAtDesc());
    }

    @PostMapping("/api/disputas")
    @PreAuthorize("hasAnyRole('ADMIN', 'TECNICO', 'CLIENTE')")
    @Transactional
    public ResponseEntity<Disputa> abrirDisputa(@RequestBody Disputa disputa) {
        solicitudRepo.findById(disputa.getContractId()).ifPresent(s -> {
            s.setEstado(EstadoSolicitud.EN_DISPUTA);
            solicitudRepo.save(s);
        });
        return ResponseEntity.ok(disputaRepo.save(disputa));
    }

    @PatchMapping("/api/disputas/{id}/resolver")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<Disputa> resolverDisputa(@PathVariable Long id, @RequestBody Map<String, Object> body, Authentication auth) {
        Disputa d = disputaRepo.findById(id).orElseThrow(() -> new ResourceNotFoundException("Disputa no encontrada"));
        d.setStatus(body.getOrDefault("status", "cerrada").toString());
        d.setResolutionNote(body.get("note") != null ? body.get("note").toString() : null);
        if (body.get("refundPercent") != null) {
            d.setRefundPercent(Integer.valueOf(body.get("refundPercent").toString()));
        }
        registrarAudit(auth.getName(), "Resolución disputa #" + id, d.getContractCode() != null ? d.getContractCode() : "#" + d.getContractId());
        return ResponseEntity.ok(disputaRepo.save(d));
    }

    @GetMapping("/api/config/public")
    public ResponseEntity<ConfiguracionPlataforma> obtenerConfig() {
        ConfiguracionPlataforma cfg = configRepo.findById(1L).orElseGet(() -> configRepo.save(
                ConfiguracionPlataforma.builder()
                        .id(1L).commissionPercent(12.0)
                        .categories("Gasfitería,Electricidad,Soldadura,Redes y Wi-Fi,Carpintería,Pintura,Cerrajería,Aire Acondicionado")
                        .coverageZones("Miraflores,San Isidro,Santiago de Surco,Barranco,San Borja,Lince,Magdalena,Jesús María")
                        .cancellationPolicy("Cancelación gratuita hasta 2 horas antes de la cita programada.")
                        .dataProtectionText("Conforme a la Ley N° 29733 de Protección de Datos Personales, ServiceHub resguarda los datos únicamente para validación y seguridad del servicio.")
                        .build()));
        return ResponseEntity.ok(cfg);
    }

    @PutMapping("/api/admin/config")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ConfiguracionPlataforma> actualizarConfig(@RequestBody ConfiguracionPlataforma cfg, Authentication auth) {
        cfg.setId(1L);
        registrarAudit(auth.getName(), "Actualización configuración plataforma", "Comisión " + cfg.getCommissionPercent() + "%");
        return ResponseEntity.ok(configRepo.save(cfg));
    }

    @GetMapping("/api/admin/audit-logs")
    @PreAuthorize("hasRole('ADMIN')")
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
}
