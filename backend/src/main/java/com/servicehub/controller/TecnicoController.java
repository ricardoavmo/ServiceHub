package com.servicehub.controller;

import com.servicehub.dto.TecnicoDTO;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.Tecnico;
import com.servicehub.model.Usuario;
import com.servicehub.repository.UsuarioRepository;
import com.servicehub.security.AuthorizationService;
import com.servicehub.service.TecnicoService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Controlador REST para técnicos: CRUD, baja lógica, consultas JPQL y seguridad
 * por roles.
 */
@RestController
@RequestMapping("/api/tecnicos")
@RequiredArgsConstructor
public class TecnicoController {

    private final TecnicoService tecnicoService;
    private final UsuarioRepository usuarioRepository;
    private final com.servicehub.repository.ResenaRepository resenaRepository;
    private final AuthorizationService authorizationService;

    /**
     * GET /api/tecnicos/mi-perfil → devuelve exclusivamente el perfil del técnico
     * autenticado.
     */
    @GetMapping("/mi-perfil")
    @PreAuthorize("hasRole('TECNICO')")
    public ResponseEntity<TecnicoDTO> miPerfil(Authentication auth) {
        Usuario user = usuarioRepository.findByUsername(auth.getName())
                .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado"));
        Tecnico tec = authorizationService.resolveTecnico(user);
        if (tec == null) {
            throw new ResourceNotFoundException("El usuario no tiene perfil de técnico asociado");
        }
        return ResponseEntity.ok(tecnicoService.obtenerPorId(tec.getId()));
    }

    /**
     * GET /api/tecnicos → lista técnicos activos (o todos si se indica
     * incluirInactivos=true).
     */
    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<TecnicoDTO>> listar(
            @RequestParam(required = false, defaultValue = "false") boolean incluirInactivos) {
        return ResponseEntity.ok(tecnicoService.listar(incluirInactivos));
    }

    /**
     * GET /api/tecnicos/disponibles → lista técnicos disponibles (público para
     * catálogo).
     */
    @GetMapping("/disponibles")
    public ResponseEntity<List<TecnicoDTO>> listarDisponibles() {
        return ResponseEntity.ok(tecnicoService.listarDisponibles());
    }

    /**
     * GET /api/tecnicos/calificacion-minima?min=4.5 → Consulta JPQL de técnicos
     * disponibles por calificación.
     */
    @GetMapping("/calificacion-minima")
    public ResponseEntity<List<TecnicoDTO>> buscarPorCalificacionMinima(
            @RequestParam(defaultValue = "4.0") Double min) {
        return ResponseEntity.ok(tecnicoService.buscarPorCalificacionMinima(min));
    }

    /**
     * GET /api/tecnicos/{id} → obtiene un técnico por ID (público para detalle de
     * catálogo).
     */
    @GetMapping("/{id}")
    public ResponseEntity<TecnicoDTO> obtener(@PathVariable Long id) {
        return ResponseEntity.ok(tecnicoService.obtenerPorId(id));
    }

    /**
     * GET /api/tecnicos/{id}/resenas → lista las reseñas verificadas de clientes que
     * completaron un servicio con este técnico (público).
     */
    @GetMapping("/{id}/resenas")
    public ResponseEntity<List<com.servicehub.model.Resena>> resenas(@PathVariable Long id) {
        return ResponseEntity.ok(resenaRepository.findByTecnicoIdAndAuthorRoleOrderByCreatedAtDesc(id, "cliente"));
    }

    /** POST /api/tecnicos → registra un nuevo técnico (solo administradores). */
    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<TecnicoDTO> crear(@Valid @RequestBody TecnicoDTO dto) {
        return ResponseEntity.status(HttpStatus.CREATED).body(tecnicoService.crear(dto));
    }

    /**
     * PUT /api/tecnicos/{id} → actualiza datos de un técnico existente (solo ADMIN
     * o el propio técnico).
     */
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TECNICO') and @authz.isOwnTecnico(#id, authentication))")
    public ResponseEntity<TecnicoDTO> actualizar(@PathVariable Long id, @Valid @RequestBody TecnicoDTO dto) {
        return ResponseEntity.ok(tecnicoService.actualizar(id, dto));
    }

    /** DELETE /api/tecnicos/{id} → baja lógica de un técnico (estado INACTIVO). */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> eliminar(@PathVariable Long id) {
        tecnicoService.eliminar(id);
        return ResponseEntity.noContent().build();
    }

    /**
     * GET /api/tecnicos/pendientes → lista técnicos pendientes de aprobación (solo
     * ADMIN).
     */
    @GetMapping("/pendientes")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<TecnicoDTO>> pendientes() {
        return ResponseEntity.ok(tecnicoService.listarPendientes());
    }

    /**
     * PATCH /api/tecnicos/{id}/aprobar → aprueba un técnico pendiente (solo ADMIN).
     */
    @PatchMapping("/{id}/aprobar")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<TecnicoDTO> aprobar(@PathVariable Long id) {
        return ResponseEntity.ok(tecnicoService.aprobar(id));
    }

    /**
     * PATCH /api/tecnicos/{id}/rechazar → rechaza un técnico pendiente (solo
     * ADMIN).
     */
    @PatchMapping("/{id}/rechazar")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<TecnicoDTO> rechazar(@PathVariable Long id,
            @RequestBody(required = false) java.util.Map<String, String> body) {
        String motivo = body != null ? (body.get("motivo") != null ? body.get("motivo") : body.get("note")) : null;
        return ResponseEntity.ok(tecnicoService.rechazar(id, motivo));
    }

    /**
     * PATCH /api/tecnicos/{id}/reactivar → reactiva un técnico previamente dado de
     * baja.
     */
    @PatchMapping("/{id}/reactivar")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<TecnicoDTO> reactivar(@PathVariable Long id) {
        return ResponseEntity.ok(tecnicoService.reactivar(id));
    }

    /**
     * PATCH /api/tecnicos/{id}/disponibilidad → alterna disponibilidad inmediata
     * del técnico (solo ADMIN o el propio técnico).
     */
    @PatchMapping("/{id}/disponibilidad")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TECNICO') and @authz.isOwnTecnico(#id, authentication))")
    public ResponseEntity<TecnicoDTO> toggleDisponibilidad(@PathVariable Long id) {
        return ResponseEntity.ok(tecnicoService.toggleDisponibilidad(id));
    }
}
