package com.servicehub.controller;

import com.servicehub.dto.SolicitudDTO;
import com.servicehub.model.EstadoSolicitud;
import com.servicehub.security.RealtimeSolicitudPublisher;
import com.servicehub.service.SolicitudService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** Controlador REST para solicitudes: ciclo de vida completo, consultas JPQL y seguridad por roles. */
@RestController
@RequestMapping("/api/solicitudes")
@RequiredArgsConstructor
public class SolicitudController {

    private final SolicitudService solicitudService;
    private final RealtimeSolicitudPublisher realtimeSolicitudPublisher;
    private final com.servicehub.service.AsignacionInteligenteService asignacionInteligenteService;

    private SolicitudDTO.Response broadcast(SolicitudDTO.Response resp) {
        return realtimeSolicitudPublisher.publish(resp);
    }

    private boolean isTecnicoOnly(Authentication auth) {
        if (auth == null) return false;
        boolean hasTecnico = auth.getAuthorities().stream().anyMatch(a -> "ROLE_TECNICO".equals(a.getAuthority()));
        boolean hasAdmin = auth.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
        return hasTecnico && !hasAdmin;
    }

    private SolicitudDTO.Response redactForCaller(SolicitudDTO.Response resp, Authentication auth) {
        return isTecnicoOnly(auth) ? realtimeSolicitudPublisher.copyWithoutPin(resp) : resp;
    }

    /** GET /api/solicitudes/abiertas-invitadas → invitaciones activas de solicitudes abiertas para el técnico autenticado. */
    @GetMapping("/abiertas-invitadas")
    @PreAuthorize("hasRole('TECNICO')")
    public ResponseEntity<List<Map<String, Object>>> misInvitacionesAbiertas(Authentication auth) {
        return ResponseEntity.ok(asignacionInteligenteService.listarInvitacionesAbiertasParaUsuario(auth));
    }

    /** POST /api/solicitudes/{id}/aceptar-abierta → el primer técnico elegible que acepta gana la solicitud abierta (@Version). */
    @PostMapping("/{id}/aceptar-abierta")
    @PreAuthorize("hasRole('TECNICO')")
    public ResponseEntity<SolicitudDTO.Response> aceptarSolicitudAbierta(
            @PathVariable Long id,
            Authentication auth) {
        Long ganadaId = asignacionInteligenteService.reclamarSolicitudAbierta(id, auth);
        return ResponseEntity.ok(broadcast(solicitudService.obtenerPorId(ganadaId)));
    }

    /** GET /api/solicitudes/{id}/ranking-asignacion → estado de invitaciones y puntajes de una solicitud abierta. */
    @GetMapping("/{id}/ranking-asignacion")
    @PreAuthorize("@authz.canAccessSolicitud(#id, authentication)")
    public ResponseEntity<List<Map<String, Object>>> rankingAsignacion(@PathVariable Long id) {
        return ResponseEntity.ok(asignacionInteligenteService.listarRankingSolicitud(id));
    }

    /** GET /api/solicitudes → lista todas las solicitudes (solo ADMIN; clientes y técnicos usan /mis-solicitudes). */
    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<SolicitudDTO.Response>> listar(@RequestParam(required = false) Long clienteId) {
        if (clienteId != null) {
            return ResponseEntity.ok(solicitudService.listarPorCliente(clienteId));
        }
        return ResponseEntity.ok(solicitudService.listar());
    }

    /** GET /api/solicitudes/mis-solicitudes → lista las solicitudes asociadas al usuario autenticado. */
    @GetMapping("/mis-solicitudes")
    @PreAuthorize("hasAnyRole('ADMIN', 'TECNICO', 'CLIENTE')")
    public ResponseEntity<List<SolicitudDTO.Response>> misSolicitudes(Authentication auth) {
        List<SolicitudDTO.Response> list = solicitudService.listarPorUsuario(auth.getName());
        if (isTecnicoOnly(auth)) {
            list = list.stream().map(realtimeSolicitudPublisher::copyWithoutPin).toList();
        }
        return ResponseEntity.ok(list);
    }

    /** GET /api/solicitudes/{id} → obtiene una solicitud por ID (solo participantes o ADMIN). */
    @GetMapping("/{id}")
    @PreAuthorize("@authz.canAccessSolicitud(#id, authentication)")
    public ResponseEntity<SolicitudDTO.Response> obtener(@PathVariable Long id, Authentication auth) {
        return ResponseEntity.ok(redactForCaller(solicitudService.obtenerPorId(id), auth));
    }

    /** POST /api/solicitudes → crea una nueva solicitud en estado SOLICITADA (solo ADMIN o el propio cliente). */
    @PostMapping
    @PreAuthorize("hasRole('ADMIN') or (hasRole('CLIENTE') and @authz.canCreateSolicitudForCliente(#dto.clienteId, authentication))")
    public ResponseEntity<SolicitudDTO.Response> crear(@Valid @RequestBody SolicitudDTO.CreateRequest dto) {
        return ResponseEntity.status(HttpStatus.CREATED).body(broadcast(solicitudService.crear(dto)));
    }

    /** POST /api/solicitudes/{id}/asignar-auto → asignación automática del mejor técnico. */
    @PostMapping("/{id}/asignar-auto")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<SolicitudDTO.Response> asignarAuto(@PathVariable Long id) {
        return ResponseEntity.ok(broadcast(solicitudService.asignarAutomaticamente(id)));
    }

    /** POST /api/solicitudes/{id}/asignar → asignación manual de un técnico específico. */
    @PostMapping("/{id}/asignar")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<SolicitudDTO.Response> asignarManual(@PathVariable Long id,
            @Valid @RequestBody SolicitudDTO.AsignacionRequest req) {
        return ResponseEntity.ok(broadcast(solicitudService.asignarManualmente(id, req.getTecnicoId())));
    }

    /** POST /api/solicitudes/{id}/reasignar → Operación transaccional con demostración de rollback atómico. */
    @PostMapping("/{id}/reasignar")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<SolicitudDTO.Response> reasignar(@PathVariable Long id,
            @Valid @RequestBody SolicitudDTO.AsignacionRequest req) {
        return ResponseEntity.ok(broadcast(solicitudService.reasignarTecnico(id, req.getTecnicoId())));
    }

    /** GET /api/solicitudes/filtro/estado-distrito → Consulta JPQL por estado y distrito (solo ADMIN). */
    @GetMapping("/filtro/estado-distrito")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<SolicitudDTO.Response>> buscarPorEstadoYDistrito(
            @RequestParam EstadoSolicitud estado,
            @RequestParam String distrito) {
        return ResponseEntity.ok(solicitudService.buscarPorEstadoYDistrito(estado, distrito));
    }

    /** GET /api/solicitudes/filtro/fechas → Consulta JPQL por rango de fechas (solo ADMIN). */
    @GetMapping("/filtro/fechas")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<SolicitudDTO.Response>> buscarPorRangoFechas(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta) {
        return ResponseEntity.ok(solicitudService.buscarPorRangoFechas(desde, hasta));
    }

    /** GET /api/solicitudes/filtro/especialidad/{especialidadId} → Consulta JPQL por especialidad (solo ADMIN). */
    @GetMapping("/filtro/especialidad/{especialidadId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<SolicitudDTO.Response>> buscarPorEspecialidad(
            @PathVariable Long especialidadId) {
        return ResponseEntity.ok(solicitudService.buscarPorEspecialidad(especialidadId));
    }

    /** PUT /api/solicitudes/{id}/diagnostico → registra diagnóstico técnico y pasa a EN_PROCESO. */
    @PutMapping("/{id}/diagnostico")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TECNICO') and @authz.canActAsTecnicoOnSolicitud(#id, authentication))")
    public ResponseEntity<SolicitudDTO.Response> diagnosticar(@PathVariable Long id,
            @Valid @RequestBody SolicitudDTO.DiagnosticoRequest req) {
        return ResponseEntity.ok(broadcast(solicitudService.diagnosticar(id, req.getDiagnostico())));
    }

    /** PUT /api/solicitudes/{id}/completar → completa la solicitud y libera al técnico asignado. */
    @PutMapping("/{id}/completar")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TECNICO') and @authz.canActAsTecnicoOnSolicitud(#id, authentication))")
    public ResponseEntity<SolicitudDTO.Response> completar(@PathVariable Long id) {
        return ResponseEntity.ok(broadcast(solicitudService.completar(id)));
    }

    /** DELETE /api/solicitudes/{id} → cancelación lógica (solo participantes o ADMIN). */
    @DeleteMapping("/{id}")
    @PreAuthorize("@authz.canAccessSolicitud(#id, authentication)")
    public ResponseEntity<SolicitudDTO.Response> cancelar(@PathVariable Long id) {
        return ResponseEntity.ok(broadcast(solicitudService.cancelar(id)));
    }

    /** PUT /api/solicitudes/{id}/cancelar → cancelar o rechazar solicitud (solo participantes o ADMIN). */
    @PutMapping("/{id}/cancelar")
    @PreAuthorize("@authz.canAccessSolicitud(#id, authentication)")
    public ResponseEntity<SolicitudDTO.Response> cancelarPut(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body) {
        String motivo = body != null ? body.getOrDefault("reason", body.get("motivo")) : null;
        return ResponseEntity.ok(broadcast(solicitudService.cancelar(id, motivo)));
    }

    /** POST /api/solicitudes/{id}/foto → sube archivo de fotografía del problema (solo cliente dueño o ADMIN). */
    @PostMapping(value = "/{id}/foto", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN') or (hasRole('CLIENTE') and @authz.canActAsClienteOnSolicitud(#id, authentication))")
    public ResponseEntity<SolicitudDTO.Response> subirFoto(
            @PathVariable Long id,
            @RequestParam("archivo") org.springframework.web.multipart.MultipartFile archivo) {
        return ResponseEntity.ok(solicitudService.guardarFoto(id, archivo));
    }

    /** GET /api/solicitudes/{id}/foto → descarga/visualiza el archivo de imagen (solo participantes o ADMIN). */
    @GetMapping(value = "/{id}/foto")
    @PreAuthorize("@authz.canAccessSolicitud(#id, authentication)")
    public ResponseEntity<org.springframework.core.io.Resource> verFoto(@PathVariable Long id) {
        org.springframework.core.io.Resource recurso = solicitudService.obtenerFoto(id);
        String contentType = "image/jpeg";
        if (recurso.getFilename() != null && recurso.getFilename().endsWith(".png")) {
            contentType = "image/png";
        } else if (recurso.getFilename() != null && recurso.getFilename().endsWith(".webp")) {
            contentType = "image/webp";
        }
        return ResponseEntity.ok()
                .contentType(org.springframework.http.MediaType.parseMediaType(contentType))
                .header(org.springframework.http.HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + recurso.getFilename() + "\"")
                .body(recurso);
    }
}
