package com.servicehub.controller;

import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.ConsentimientoDatos;
import com.servicehub.model.Usuario;
import com.servicehub.repository.UsuarioRepository;
import com.servicehub.service.PrivacyComplianceService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Controlador REST para cumplimiento de la Ley N° 29733 (Protección de Datos Personales - Perú):
 * consulta pública de política vigente, estado de consentimiento, aceptación expresa y derechos ARCO.
 */
@RestController
@RequiredArgsConstructor
public class PrivacidadController {

    private final PrivacyComplianceService privacyService;
    private final UsuarioRepository usuarioRepository;

    /** Endpoint público con la política de privacidad vigente y referencia a la Ley N° 29733. */
    @GetMapping("/api/privacidad/politica")
    public ResponseEntity<Map<String, Object>> obtenerPolitica() {
        return ResponseEntity.ok(privacyService.obtenerPoliticaPublica());
    }

    /** Devuelve el último consentimiento registrado del usuario autenticado y sus solicitudes ARCO. */
    @GetMapping("/api/privacidad/mi-estado")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> miEstado(Authentication auth) {
        Usuario u = resolveUsuario(auth);
        return ResponseEntity.ok(privacyService.obtenerMiEstado(u));
    }

    /** Registra la aceptación expresa de la versión vigente de la política de privacidad con fecha e IP. */
    @PostMapping("/api/privacidad/consentimiento")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> registrarConsentimiento(
            Authentication auth,
            HttpServletRequest request) {
        Usuario u = resolveUsuario(auth);
        ConsentimientoDatos saved = privacyService.registrarConsentimiento(
                u, extractClientIp(request), request.getHeader("User-Agent"));
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("id", saved.getId());
        res.put("accepted", saved.isAccepted());
        res.put("policyVersion", saved.getPolicyVersion());
        res.put("acceptedAt", saved.getAcceptedAt());
        return ResponseEntity.status(HttpStatus.CREATED).body(res);
    }

    /** Crea una solicitud auditable de eliminación/supresión de datos personales (Derecho ARCO). */
    @PostMapping("/api/privacidad/solicitar-eliminacion")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> solicitarEliminacion(
            @Valid @RequestBody(required = false) EliminacionRequest body,
            Authentication auth,
            HttpServletRequest request) {
        Usuario u = resolveUsuario(auth);
        String motivo = body != null ? body.getMotivo() : null;
        Map<String, Object> created = privacyService.solicitarEliminacion(u, motivo, extractClientIp(request));
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    /** Lista todas las solicitudes de eliminación de datos personales para revisión administrativa. */
    @GetMapping("/api/admin/privacidad/eliminaciones")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<Map<String, Object>>> listarEliminacionesAdmin() {
        return ResponseEntity.ok(privacyService.listarSolicitudesEliminacion());
    }

    /** Procesa o rechaza una solicitud ARCO de eliminación de datos personales (anonimización irreversible). */
    @PatchMapping("/api/admin/privacidad/eliminaciones/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> procesarEliminacionAdmin(
            @PathVariable Long id,
            @Valid @RequestBody ResolverEliminacionRequest body,
            Authentication auth) {
        return ResponseEntity.ok(privacyService.procesarEliminacion(
                id,
                body != null ? body.getDecision() : null,
                body != null ? body.getNote() : null,
                auth.getName()));
    }

    private Usuario resolveUsuario(Authentication auth) {
        return usuarioRepository.findByUsername(auth.getName())
                .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado"));
    }

    private String extractClientIp(HttpServletRequest request) {
        if (request == null) return "unknown";
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }

    @Data
    public static class EliminacionRequest {
        @Size(max = 500, message = "El motivo no puede superar los 500 caracteres")
        private String motivo;
    }

    @Data
    public static class ResolverEliminacionRequest {
        @Size(max = 30)
        private String decision;
        @Size(max = 500)
        private String note;
    }
}
