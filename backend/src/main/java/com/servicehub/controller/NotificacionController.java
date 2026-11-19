package com.servicehub.controller;

import com.servicehub.model.Notificacion;
import com.servicehub.model.SolicitudServicio;
import com.servicehub.repository.NotificacionRepository;
import com.servicehub.security.AuthorizationService;
import com.servicehub.service.SolicitudService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Controlador REST para notificaciones por rol y alertas SOS. */
@RestController
@RequiredArgsConstructor
public class NotificacionController {

    private final NotificacionRepository notificacionRepo;
    private final SolicitudService solicitudService;
    private final AuthorizationService authorizationService;

    @GetMapping("/api/notificaciones")
    @PreAuthorize("hasAnyRole('ADMIN', 'TECNICO', 'CLIENTE')")
    @Transactional(readOnly = true)
    public ResponseEntity<List<Notificacion>> listar(
            @RequestParam(required = false) String role,
            Authentication auth) {
        String effectiveRole = resolveEffectiveRole(role, auth);
        return ResponseEntity.ok(notificacionRepo.findByTargetRoleOrderByCreatedAtDesc(effectiveRole));
    }

    @PatchMapping("/api/notificaciones/leer-todas")
    @PreAuthorize("hasAnyRole('ADMIN', 'TECNICO', 'CLIENTE')")
    @Transactional
    public ResponseEntity<Void> leerTodas(
            @RequestParam(required = false) String role,
            Authentication auth) {
        String effectiveRole = resolveEffectiveRole(role, auth);
        List<Notificacion> list = notificacionRepo.findByTargetRoleOrderByCreatedAtDesc(effectiveRole);
        list.forEach(n -> n.setRead(true));
        notificacionRepo.saveAll(list);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/api/contratos/{id}/sos")
    @PreAuthorize("@authz.canAccessSolicitud(#id, authentication)")
    @Transactional
    public ResponseEntity<Map<String, String>> triggerSos(@PathVariable Long id) {
        SolicitudServicio sol = solicitudService.findEntity(id);
        String dist = sol.getDistrito() != null ? sol.getDistrito().getNombre() : "Lima";
        notificacionRepo.save(Notificacion.builder()
                .targetRole("admin")
                .solicitud(sol)
                .type("sistema")
                .title("ALERTA SOS ACTIVADA")
                .message("Emergencia reportada en contrato " + (sol.getCodigo() != null ? sol.getCodigo() : "#" + id)
                        + " (" + dist + ")")
                .build());
        return ResponseEntity.ok(Map.of("status", "SOS_SENT"));
    }

    private String resolveEffectiveRole(String requestedRole, Authentication auth) {
        String authRole = authorizationService.resolveRoleForUser(auth);
        if ("admin".equals(authRole) && requestedRole != null && !requestedRole.isBlank()) {
            return requestedRole.toLowerCase();
        }
        return authRole;
    }
}
