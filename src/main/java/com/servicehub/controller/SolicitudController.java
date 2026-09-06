package com.servicehub.controller;

import com.servicehub.dto.SolicitudDTO;
import com.servicehub.service.SolicitudService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Controlador REST para solicitudes: ciclo completo en /api/solicitudes. */
@RestController
@RequestMapping("/api/solicitudes")
@RequiredArgsConstructor
public class SolicitudController {

    private final SolicitudService solicitudService;

    /** GET /api/solicitudes → lista todas las solicitudes. */
    @GetMapping
    public ResponseEntity<List<SolicitudDTO.Response>> listar() {
        return ResponseEntity.ok(solicitudService.listar());
    }

    /** GET /api/solicitudes/{id} → obtiene una solicitud por ID. */
    @GetMapping("/{id}")
    public ResponseEntity<SolicitudDTO.Response> obtener(@PathVariable Long id) {
        return ResponseEntity.ok(solicitudService.obtenerPorId(id));
    }

    /** POST /api/solicitudes → crea una nueva solicitud en estado SOLICITADA. */
    @PostMapping
    public ResponseEntity<SolicitudDTO.Response> crear(@Valid @RequestBody SolicitudDTO.CreateRequest dto) {
        return ResponseEntity.status(HttpStatus.CREATED).body(solicitudService.crear(dto));
    }

    /** POST /api/solicitudes/{id}/asignar-auto → asignación automática del mejor técnico. */
    @PostMapping("/{id}/asignar-auto")
    public ResponseEntity<SolicitudDTO.Response> asignarAuto(@PathVariable Long id) {
        return ResponseEntity.ok(solicitudService.asignarAutomaticamente(id));
    }

    /** POST /api/solicitudes/{id}/asignar → asignación manual de un técnico específico. */
    @PostMapping("/{id}/asignar")
    public ResponseEntity<SolicitudDTO.Response> asignarManual(@PathVariable Long id,
            @Valid @RequestBody SolicitudDTO.AsignacionRequest req) {
        return ResponseEntity.ok(solicitudService.asignarManualmente(id, req.getTecnicoId()));
    }

    /** PUT /api/solicitudes/{id}/diagnostico → registra diagnóstico y pasa a EN_PROCESO. */
    @PutMapping("/{id}/diagnostico")
    public ResponseEntity<SolicitudDTO.Response> diagnosticar(@PathVariable Long id,
            @Valid @RequestBody SolicitudDTO.DiagnosticoRequest req) {
        return ResponseEntity.ok(solicitudService.diagnosticar(id, req.getDiagnostico()));
    }

    /** PUT /api/solicitudes/{id}/completar → completa la solicitud y libera al técnico. */
    @PutMapping("/{id}/completar")
    public ResponseEntity<SolicitudDTO.Response> completar(@PathVariable Long id) {
        return ResponseEntity.ok(solicitudService.completar(id));
    }

    /** DELETE /api/solicitudes/{id} → cancelación lógica (estado CANCELADA). */
    @DeleteMapping("/{id}")
    public ResponseEntity<SolicitudDTO.Response> cancelar(@PathVariable Long id) {
        return ResponseEntity.ok(solicitudService.cancelar(id));
    }
}
