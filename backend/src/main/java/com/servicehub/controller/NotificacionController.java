package com.servicehub.controller;

import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.*;
import com.servicehub.repository.NotificacionEntregaRepository;
import com.servicehub.repository.NotificacionRepository;
import com.servicehub.repository.UsuarioRepository;
import com.servicehub.security.AuthorizationService;
import com.servicehub.service.SolicitudService;
import com.servicehub.service.notification.ExternalNotificationService;
import com.servicehub.service.notification.WebPushNotificationChannel;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Controlador REST para notificaciones internas, preferencias externas, suscripciones Web Push y alertas SOS. */
@RestController
@RequiredArgsConstructor
public class NotificacionController {

    private final NotificacionRepository notificacionRepo;
    private final NotificacionEntregaRepository entregaRepo;
    private final UsuarioRepository usuarioRepo;
    private final SolicitudService solicitudService;
    private final AuthorizationService authorizationService;
    private final ExternalNotificationService externalNotificationService;
    private final WebPushNotificationChannel webPushChannel;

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

    @GetMapping("/api/notificaciones/preferencias")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> obtenerPreferencias(Authentication auth) {
        Usuario user = resolveUser(auth);
        return ResponseEntity.ok(Map.of(
                "preferencias", externalNotificationService.obtenerPreferenciasUsuario(user.getId()),
                "vapidPublicKey", webPushChannel.getVapidPublicKey() != null ? webPushChannel.getVapidPublicKey() : ""));
    }

    @PutMapping("/api/notificaciones/preferencias")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<Map<String, Object>>> actualizarPreferencias(
            @RequestBody List<PreferenciaDto> items,
            Authentication auth) {
        Usuario user = resolveUser(auth);
        List<ExternalNotificationService.PreferenciaInput> inputs = items.stream()
                .map(i -> new ExternalNotificationService.PreferenciaInput(i.getCanal(), i.getTipoEvento(), i.isHabilitado()))
                .toList();
        return ResponseEntity.ok(externalNotificationService.actualizarPreferencias(user, inputs));
    }

    @PostMapping("/api/notificaciones/push-subscription")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> registrarPushSubscription(
            @RequestBody PushSubscriptionRequest req,
            Authentication auth) {
        Usuario user = resolveUser(auth);
        WebPushSubscription saved = externalNotificationService.registrarSuscripcionPush(
                user, req.getEndpoint(), req.getP256dh(), req.getAuthSecret());
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "id", saved.getId(),
                "endpoint", saved.getEndpoint()));
    }

    @GetMapping("/api/notificaciones/entregas")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ResponseEntity<List<NotificacionEntrega>> historialEntregas(Authentication auth) {
        Usuario user = resolveUser(auth);
        if (user.getRol() == Rol.ADMIN) {
            return ResponseEntity.ok(entregaRepo.findTop100ByOrderByCreatedAtDesc());
        }
        return ResponseEntity.ok(entregaRepo.findTop50ByUsuarioIdOrderByCreatedAtDesc(user.getId()));
    }

    @PostMapping("/api/contratos/{id}/sos")
    @PreAuthorize("@authz.canAccessSolicitud(#id, authentication)")
    @Transactional
    public ResponseEntity<Map<String, String>> triggerSos(@PathVariable Long id) {
        SolicitudServicio sol = solicitudService.findEntity(id);
        String dist = sol.getDistrito() != null ? sol.getDistrito().getNombre() : "Lima";
        String codigo = sol.getCodigo() != null ? sol.getCodigo() : "#" + id;
        notificacionRepo.save(Notificacion.builder()
                .targetRole("admin")
                .solicitud(sol)
                .type("sistema")
                .title("ALERTA SOS ACTIVADA")
                .message("Emergencia reportada en contrato " + codigo + " (" + dist + ")")
                .build());
        externalNotificationService.notifyAdminsAsync(
                TipoEventoNotificacion.SOS_ADMIN,
                Map.of("codigo", codigo, "detalle", "Emergencia reportada en " + dist + "."));
        return ResponseEntity.ok(Map.of("status", "SOS_SENT"));
    }

    private Usuario resolveUser(Authentication auth) {
        return usuarioRepo.findByUsername(auth.getName())
                .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado"));
    }

    private String resolveEffectiveRole(String requestedRole, Authentication auth) {
        String authRole = authorizationService.resolveRoleForUser(auth);
        if ("admin".equals(authRole) && requestedRole != null && !requestedRole.isBlank()) {
            return requestedRole.toLowerCase();
        }
        return authRole;
    }

    @Data
    public static class PreferenciaDto {
        private CanalNotificacion canal;
        private TipoEventoNotificacion tipoEvento;
        private boolean habilitado;
    }

    @Data
    public static class PushSubscriptionRequest {
        private String endpoint;
        private String p256dh;
        private String authSecret;
    }
}
